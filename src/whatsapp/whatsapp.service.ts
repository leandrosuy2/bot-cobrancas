import { Injectable, Logger } from '@nestjs/common';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  WASocket,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import * as qrcode from 'qrcode-terminal';
import * as fs from 'fs';
import * as path from 'path';
import pino from 'pino';

export interface LogEntry {
  timestamp: Date;
  level: 'info' | 'error' | 'success' | 'warning';
  message: string;
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);
  private socket: WASocket | null = null;
  private connectionState: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private qrCode: string | null = null;
  private logs: LogEntry[] = [];
  private readonly maxLogs = 100;

  private addLog(level: LogEntry['level'], message: string) {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level,
      message,
    };
    this.logs.push(logEntry);
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }
    this.logger.log(`[${level.toUpperCase()}] ${message}`);
  }

  private clearAuthState(): void {
    const authDir = path.join(process.cwd(), 'auth_info_baileys');
    if (fs.existsSync(authDir)) {
      try {
        const files = fs.readdirSync(authDir);
        files.forEach((file) => {
          fs.unlinkSync(path.join(authDir, file));
        });
        this.addLog('info', 'Credenciais antigas removidas');
      } catch (error) {
        this.addLog('warning', 'Erro ao limpar credenciais: ' + (error instanceof Error ? error.message : String(error)));
      }
    }
  }

  async startSession(): Promise<string> {
    if (this.connectionState === 'connected') {
      this.addLog('warning', 'Sessão já está ativa');
      throw new Error('Sessão já está ativa');
    }

    if (this.connectionState === 'connecting') {
      this.addLog('warning', 'Conexão já em andamento');
      throw new Error('Conexão já em andamento');
    }

    // Limpar socket anterior se existir
    if (this.socket) {
      try {
        this.socket.end(undefined);
      } catch (error) {
        // Ignorar erros ao fechar socket antigo
      }
      this.socket = null;
    }

    try {
      this.connectionState = 'connecting';
      this.qrCode = null; // Limpar QR code anterior
      this.addLog('info', 'Iniciando conexão com WhatsApp...');

      // Garantir que o diretório de autenticação existe
      const authDir = path.join(process.cwd(), 'auth_info_baileys');
      if (!fs.existsSync(authDir)) {
        fs.mkdirSync(authDir, { recursive: true });
        this.addLog('info', 'Diretório de autenticação criado');
      }

      // Verificar se há credenciais antigas e limpar se necessário
      // (isso será feito automaticamente se houver logout durante a conexão)
      const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
      
      // Se não há credenciais válidas, o Baileys gerará um novo QR code
      if (!state.creds.registered) {
        this.addLog('info', 'Nenhuma credencial encontrada, será necessário escanear QR Code');
      }

      // Configurar logger do Baileys
      const logger = pino({ level: 'silent' }); // Silenciar logs do Baileys, usamos nossos próprios logs

      this.socket = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger,
      });

      this.socket.ev.on('creds.update', saveCreds);

      // Promise para aguardar QR code ou conexão
      let qrResolver: ((value: string) => void) | null = null;
      let connectionResolver: ((value: string) => void) | null = null;
      let closeRejecter: ((error: Error) => void) | null = null;
      const qrPromise = new Promise<string>((resolve) => {
        qrResolver = resolve;
      });
      const connectionPromise = new Promise<string>((resolve) => {
        connectionResolver = resolve;
      });
      const closePromise = new Promise<string>((_, reject) => {
        closeRejecter = reject;
      });

      this.socket.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr, isNewLogin } = update;

        // Log detalhado para debug
        if (update.qr || update.connection) {
          this.addLog('info', `Connection update: connection=${connection}, qr=${!!qr}, isNewLogin=${isNewLogin}`);
        }

        if (qr) {
          this.qrCode = qr;
          this.addLog('info', 'QR Code gerado');
          qrcode.generate(qr, { small: true });
          if (qrResolver) {
            qrResolver(qr);
            qrResolver = null;
          }
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;

          this.connectionState = 'disconnected';
          this.qrCode = null;

          if (isLoggedOut) {
            this.addLog('info', 'Sessão desconectada (logout realizado) - Limpando credenciais');
            // Limpar credenciais quando há logout
            this.clearAuthState();
            // Rejeitar a promise para indicar que precisa tentar novamente
            if (closeRejecter) {
              closeRejecter(new Error('Sessão foi desconectada. Credenciais limpas. Tente /session/start novamente.'));
              closeRejecter = null;
            }
          } else {
            this.addLog('warning', `Conexão fechada (código: ${statusCode}). Use /session/start para reconectar.`);
            if (closeRejecter) {
              closeRejecter(new Error(`Conexão fechada (código: ${statusCode}). Tente /session/start novamente.`));
              closeRejecter = null;
            }
          }
          
          // Limpar socket mas não tentar reconectar automaticamente
          this.socket = null;
        } else if (connection === 'open') {
          this.connectionState = 'connected';
          this.qrCode = null;
          this.addLog('success', 'WhatsApp conectado com sucesso!');
          if (connectionResolver) {
            connectionResolver('already_connected');
            connectionResolver = null;
          }
        } else if (connection === 'connecting') {
          this.addLog('info', 'Conectando...');
        }
      });

      // Aguardar QR code ou conexão com timeout de 30 segundos
      const timeoutPromise = new Promise<string>((_, reject) => {
        setTimeout(() => {
          reject(new Error('Timeout aguardando QR Code ou conexão'));
        }, 30000);
      });

      try {
        const result = await Promise.race([
          qrPromise,
          connectionPromise,
          closePromise,
          timeoutPromise,
        ]);
        return result;
      } catch (error) {
        // Se deu timeout, verificar se já temos QR code ou conexão
        // Usar verificação de string para evitar erro de tipo do TypeScript
        const currentState = this.connectionState as string;
        if (currentState === 'connected') {
          return 'already_connected';
        }
        if (this.qrCode) {
          return this.qrCode;
        }
        throw error;
      }
    } catch (error) {
      this.connectionState = 'disconnected';
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.addLog('error', `Erro ao iniciar sessão: ${errorMessage}`);
      if (errorStack) {
        this.logger.error(errorStack);
      }
      throw new Error(`Erro ao iniciar sessão: ${errorMessage}`);
    }
  }

  getSessionStatus(): { connected: boolean; state: string } {
    return {
      connected: this.connectionState === 'connected',
      state: this.connectionState,
    };
  }

  async sendMessage(phoneNumber: string, message: string): Promise<void> {
    if (!this.socket || this.connectionState !== 'connected') {
      this.addLog('error', 'WhatsApp não está conectado');
      throw new Error('WhatsApp não está conectado. Inicie a sessão primeiro.');
    }

    try {
      // Formatar número (remover caracteres especiais e adicionar @s.whatsapp.net)
      const formattedNumber = this.formatPhoneNumber(phoneNumber);
      const jid = `${formattedNumber}@s.whatsapp.net`;

      this.addLog('info', `Verificando se ${phoneNumber} está no WhatsApp...`);

      // Verificar se o número está no WhatsApp
      const [result] = await this.socket.onWhatsApp(jid);
      
      if (!result || !result.exists) {
        this.addLog('error', `O número ${phoneNumber} não está no WhatsApp`);
        throw new Error(`O número ${phoneNumber} não está registrado no WhatsApp`);
      }

      this.addLog('info', `Número ${phoneNumber} confirmado no WhatsApp. Enviando mensagem...`);

      // Enviar mensagem e aguardar confirmação
      const sendResult = await this.socket.sendMessage(jid, { text: message });

      if (sendResult) {
        const messageId = sendResult.key?.id || 'N/A';
        const messageStatus = sendResult.status || 'unknown';
        this.addLog('success', `Mensagem enviada para ${phoneNumber} (Message ID: ${messageId}, Status: ${messageStatus})`);
        
        // Aguardar um pouco para garantir que a mensagem foi processada
        await new Promise((resolve) => setTimeout(resolve, 500));
      } else {
        this.addLog('warning', `Mensagem pode não ter sido enviada para ${phoneNumber} - resposta vazia`);
        throw new Error('Resposta vazia do servidor ao enviar mensagem');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorDetails = error instanceof Error && error.stack ? error.stack : '';
      this.addLog('error', `Erro ao enviar mensagem para ${phoneNumber}: ${errorMessage}`);
      this.logger.error(`Detalhes do erro: ${errorDetails}`);
      throw new Error(`Erro ao enviar mensagem: ${errorMessage}`);
    }
  }

  private formatPhoneNumber(phoneNumber: string): string {
    // Remove todos os caracteres não numéricos, incluindo o +
    let cleaned = phoneNumber.replace(/\D/g, '');

    // Se começar com 0, remove
    if (cleaned.startsWith('0')) {
      cleaned = cleaned.substring(1);
    }

    // Se não começar com código do país, assume Brasil (55)
    // Números brasileiros têm 10 ou 11 dígitos (DDD + número)
    if (!cleaned.startsWith('55') && cleaned.length >= 10 && cleaned.length <= 11) {
      cleaned = '55' + cleaned;
    }

    // Validar se o número tem pelo menos 10 dígitos (código do país + número)
    if (cleaned.length < 10) {
      throw new Error(`Número de telefone inválido: ${phoneNumber} (muito curto após formatação)`);
    }

    // Validar se não é muito longo (máximo 15 dígitos para números internacionais)
    if (cleaned.length > 15) {
      throw new Error(`Número de telefone inválido: ${phoneNumber} (muito longo após formatação)`);
    }

    return cleaned;
  }

  async logout(): Promise<void> {
    try {
      if (this.socket) {
        this.addLog('info', 'Fazendo logout...');
        await this.socket.logout();
        this.socket = null;
      }
      this.connectionState = 'disconnected';
      this.qrCode = null;
      this.addLog('success', 'Logout realizado com sucesso');
    } catch (error) {
      this.addLog('error', `Erro ao fazer logout: ${error.message}`);
      throw error;
    }
  }

  getLogs(): LogEntry[] {
    return this.logs;
  }

  getQrCode(): string | null {
    return this.qrCode;
  }
}

