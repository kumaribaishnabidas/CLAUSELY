import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ContractsModule } from './contracts/contracts.module';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, AuthModule, ContractsModule],
  controllers: [HealthController],
})
export class AppModule {}
