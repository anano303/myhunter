import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../types/role.enum';
import { SiteContent } from './site-content.schema';

// Only these keys can be read/written, so the endpoint can't be used as a
// general-purpose key/value store.
const ALLOWED_KEYS = [
  'installment-terms-bog',
  'installment-terms-credo',
  // JSON: { address, hours, phone } – store pickup point shown at checkout
  'pickup-address',
];
const MAX_CONTENT_LENGTH = 20000;
export const ADMIN_EMAIL_KEY = 'admin-email';

@Controller('site-content')
export class SiteContentController {
  constructor(
    @InjectModel(SiteContent.name)
    private readonly siteContentModel: Model<SiteContent>,
  ) {}

  private assertKey(key: string) {
    if (!ALLOWED_KEYS.includes(key)) {
      throw new BadRequestException('Unknown content key');
    }
  }

  // Where admin notifications (new orders, contact form, out of stock) go.
  // Not public: only admins can read or change it.
  @Get('settings/admin-email')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.Admin)
  async getAdminEmail() {
    const doc = await this.siteContentModel
      .findOne({ key: ADMIN_EMAIL_KEY })
      .lean();
    return {
      email: doc?.content || null,
      fallback: process.env.ADMIN_EMAIL || 'ssbbmarket@gmail.com',
    };
  }

  @Put('settings/admin-email')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.Admin)
  async updateAdminEmail(@Body() body: { email?: string }, @Req() req: any) {
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    // Empty = go back to ADMIN_EMAIL from .env.
    // Several addresses may be given, separated by commas.
    const addresses = email
      ? email.split(',').map((part) => part.trim())
      : [];
    const isValid = (value: string) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
    if (addresses.length > 5 || addresses.some((a) => !isValid(a))) {
      throw new BadRequestException('Invalid email address');
    }

    await this.siteContentModel.findOneAndUpdate(
      { key: ADMIN_EMAIL_KEY },
      {
        $set: {
          content: addresses.join(', '),
          updatedBy: req.user?.email || req.user?._id?.toString(),
        },
      },
      { upsert: true },
    );
    return this.getAdminEmail();
  }

  @Get(':key')
  async get(@Param('key') key: string) {
    this.assertKey(key);
    const doc = await this.siteContentModel.findOne({ key }).lean();
    return {
      key,
      content: doc?.content ?? null,
      updatedAt: (doc as any)?.updatedAt ?? null,
    };
  }

  @Put(':key')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.Admin)
  async update(
    @Param('key') key: string,
    @Body() body: { content?: string },
    @Req() req: any,
  ) {
    this.assertKey(key);

    if (typeof body?.content !== 'string') {
      throw new BadRequestException('content must be a string');
    }
    if (body.content.length > MAX_CONTENT_LENGTH) {
      throw new BadRequestException('content is too long');
    }

    const doc = await this.siteContentModel.findOneAndUpdate(
      { key },
      {
        $set: {
          content: body.content,
          updatedBy: req.user?.email || req.user?._id?.toString(),
        },
      },
      { upsert: true, new: true },
    );

    return { key, content: doc.content, updatedAt: (doc as any).updatedAt };
  }
}
