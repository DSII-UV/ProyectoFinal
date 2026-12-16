import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { HttpMiddleware } from './http.middleware';
import { MetricasController } from './metricas.controller';
import { MetricasService } from './metricas.service';

@Module({
  controllers: [MetricasController],
  providers: [MetricasService],
  exports: [MetricasService],
})
export class ObservabilidadModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HttpMiddleware).forRoutes('*path');
  }
}
