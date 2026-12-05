import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/**
 * Small pieces of site text that an admin can edit from the website,
 * e.g. the installment terms shown in the footer.
 */
@Schema({ timestamps: true, collection: 'sitecontents' })
export class SiteContent extends Document {
  @Prop({ required: true, unique: true })
  key: string;

  @Prop({ required: true, default: '' })
  content: string;

  @Prop()
  updatedBy?: string;
}

export const SiteContentSchema = SchemaFactory.createForClass(SiteContent);
