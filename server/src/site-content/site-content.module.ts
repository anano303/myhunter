import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SiteContent, SiteContentSchema } from './site-content.schema';
import { SiteContentController } from './site-content.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SiteContent.name, schema: SiteContentSchema },
    ]),
  ],
  controllers: [SiteContentController],
})
export class SiteContentModule {}
