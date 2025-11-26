import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // Habilita CORS para permitir requisições de qualquer origem
  app.enableCors();
  
  // Habilita validação global
  app.useGlobalPipes(new ValidationPipe());
  
  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 API Baylaes rodando na porta ${port}`);
  console.log(`📱 Endpoints disponíveis:`);
  console.log(`   POST /session/start - Iniciar sessão WhatsApp`);
  console.log(`   GET  /session/status - Status da sessão`);
  console.log(`   POST /send - Enviar mensagem de cobrança`);
  console.log(`   POST /logout - Encerrar sessão`);
  console.log(`   GET  /logs - Ver logs temporários`);
}
bootstrap();
