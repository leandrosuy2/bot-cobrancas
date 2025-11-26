# API Baylaes - Bot de Cobranças via WhatsApp

API desenvolvida em NestJS com integração Baileys para envio automatizado de cobranças via WhatsApp. O sistema funciona sem banco de dados, utilizando apenas memória temporária durante a execução.

## 🚀 Características

- ✅ Conexão WhatsApp via Baileys
- ✅ Geração de QR Code para autenticação
- ✅ Envio de mensagens de cobrança
- ✅ Sistema de logs em memória
- ✅ Sem banco de dados (armazenamento temporário apenas)
- ✅ API REST minimalista

## 📦 Instalação

```bash
npm install
```

## 🏃 Executando a aplicação

```bash
# Modo desenvolvimento (com hot-reload)
npm run start:dev

# Modo produção
npm run start:prod
```

A API estará disponível em `http://localhost:3000`

## 📡 Endpoints

### POST `/session/start`
Inicia uma nova sessão WhatsApp e retorna o QR Code para autenticação.

**Resposta:**
```json
{
  "success": true,
  "qrCode": "código_qr_aqui",
  "message": "QR Code gerado com sucesso. Escaneie com o WhatsApp."
}
```

### GET `/session/status`
Verifica o status da conexão WhatsApp.

**Resposta:**
```json
{
  "success": true,
  "connected": true,
  "state": "connected"
}
```

### POST `/send`
Envia uma mensagem de cobrança para um número específico.

**Body:**
```json
{
  "phoneNumber": "5511999999999",
  "message": "Olá! Esta é uma mensagem de cobrança. 📧\n\nPor favor, entre em contato."
}
```

**Resposta:**
```json
{
  "success": true,
  "message": "Mensagem enviada com sucesso"
}
```

**Formato do número:**
- Aceita números com ou sem formatação
- Exemplos: `11999999999`, `(11) 99999-9999`, `5511999999999`
- O sistema formata automaticamente para o padrão internacional

### POST `/logout`
Encerra a sessão WhatsApp atual.

**Resposta:**
```json
{
  "success": true,
  "message": "Logout realizado com sucesso"
}
```

### GET `/logs`
Retorna os logs temporários da aplicação (últimos 100 registros).

**Resposta:**
```json
{
  "success": true,
  "logs": [
    {
      "timestamp": "2025-11-26T17:53:00.000Z",
      "level": "success",
      "message": "WhatsApp conectado com sucesso!"
    }
  ],
  "count": 1
}
```

## 📝 Exemplo de Uso

### 1. Iniciar sessão
```bash
curl -X POST http://localhost:3000/session/start
```

Escaneie o QR Code retornado com o WhatsApp.

### 2. Verificar status
```bash
curl http://localhost:3000/session/status
```

### 3. Enviar cobrança
```bash
curl -X POST http://localhost:3000/send \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "5511999999999",
    "message": "Olá! Lembrete de pagamento pendente. 💰"
  }'
```

### 4. Ver logs
```bash
curl http://localhost:3000/logs
```

### 5. Fazer logout
```bash
curl -X POST http://localhost:3000/logout
```

## 🔧 Tecnologias

- **NestJS** - Framework Node.js
- **Baileys** - Biblioteca WhatsApp Web API
- **TypeScript** - Linguagem de programação
- **class-validator** - Validação de DTOs

## ⚠️ Observações

- A sessão é mantida apenas enquanto a aplicação estiver rodando
- Os dados são armazenados temporariamente em memória
- A pasta `auth_info_baileys` é criada automaticamente para armazenar as credenciais da sessão
- Após reiniciar a aplicação, será necessário escanear o QR Code novamente (a menos que as credenciais estejam salvas)

## 📄 Licença

Este projeto é privado e não possui licença pública.
