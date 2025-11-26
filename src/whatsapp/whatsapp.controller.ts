import {
  Controller,
  Post,
  Get,
  Body,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { WhatsAppService } from './whatsapp.service';
import { SendMessageDto } from './dto/send-message.dto';

@Controller()
export class WhatsAppController {
  constructor(private readonly whatsappService: WhatsAppService) {}

  @Post('session/start')
  async startSession() {
    try {
      const qrCode = await this.whatsappService.startSession();
      return {
        success: true,
        qrCode: qrCode === 'already_connected' ? null : qrCode,
        message:
          qrCode === 'already_connected'
            ? 'Sessão já está conectada'
            : 'QR Code gerado com sucesso. Escaneie com o WhatsApp.',
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Erro ao iniciar sessão',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('session/status')
  getSessionStatus() {
    const status = this.whatsappService.getSessionStatus();
    return {
      success: true,
      ...status,
    };
  }

  @Post('send')
  async sendMessage(@Body() sendMessageDto: SendMessageDto) {
    try {
      if (!sendMessageDto.phoneNumber || !sendMessageDto.message) {
        throw new HttpException(
          {
            success: false,
            message: 'phoneNumber e message são obrigatórios',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.whatsappService.sendMessage(
        sendMessageDto.phoneNumber,
        sendMessageDto.message,
      );

      return {
        success: true,
        message: 'Mensagem enviada com sucesso',
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Erro ao enviar mensagem',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('logout')
  async logout() {
    try {
      await this.whatsappService.logout();
      return {
        success: true,
        message: 'Logout realizado com sucesso',
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Erro ao fazer logout',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('logs')
  getLogs() {
    const logs = this.whatsappService.getLogs();
    return {
      success: true,
      logs,
      count: logs.length,
    };
  }
}

