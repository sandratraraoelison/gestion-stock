import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [DemoModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
