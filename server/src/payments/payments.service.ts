import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { OrdersService } from '../orders/services/orders.service';
import { EmailService } from '../email/services/email.services';

// Amount limits set by Bank of Georgia (GEL).
// bnpl ("ნაწილ-ნაწილ"): 45–5,000, see https://bankofgeorgia.ge/ka/retail/bnpl
// bog_loan (online installment): 45–15,000, see https://api.bog.ge/docs/installment/regulation
const BOG_INSTALLMENT_LIMITS: Record<
  'bnpl' | 'bog_loan',
  { min: number; max: number }
> = {
  bnpl: { min: 45, max: 5000 },
  bog_loan: { min: 45, max: 15000 },
};

interface BogTokenResponse {
  access_token: string;
}

interface BogPaymentResponse {
  id: string;
  _links: {
    redirect: {
      href: string;
    };
  };
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly ordersService: OrdersService,
    private readonly emailService: EmailService,
  ) {}

  private async getToken(): Promise<string> {
    try {
      const clientId = this.configService.get<string>('BOG_CLIENT_ID');
      const clientSecret = this.configService.get<string>('BOG_CLIENT_SECRET');

      if (!clientId || !clientSecret) {
        throw new Error('BOG credentials are not configured');
      }

      const response = await axios.post<BogTokenResponse>(
        'https://oauth2.bog.ge/auth/realms/bog/protocol/openid-connect/token',
        new URLSearchParams({
          grant_type: 'client_credentials',
        }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization:
              'Basic ' +
              Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
          },
        },
      );

      return response.data.access_token;
    } catch (error) {
      console.error('BOG Token Error:', error.message);
      throw error;
    }
  }

  async createPayment(data: {
    product: {
      quantity: number;
      unitPrice: number;
      productId: string;
      productName: string;
      totalPrice: number;
    };
    customer: {
      firstName: string;
      lastName: string;
      personalId: string;
      address: string;
      phoneNumber: string;
      email: string;
    };
    successUrl?: string;
    failUrl?: string;
  }) {
    try {
      const token = await this.getToken();
      const externalOrderId = uuidv4();

      let orderForRedirect: any = null;
      try {
        orderForRedirect = await this.ordersService.findById(
          data.product.productId,
        );
      } catch (error) {
        console.warn(
          '⚠️ Could not fetch order while preparing BOG payment redirect URLs:',
          error.message,
        );
      }

      const friendlyOrderNumber =
        orderForRedirect?.orderNumber ||
        orderForRedirect?.externalOrderId ||
        orderForRedirect?._id?.toString() ||
        data.product.productId;
      const mongoId = orderForRedirect?._id?.toString() || null;
      const appendOrderParams = (
        url: string | undefined,
        defaultUrl: string,
      ): string => {
        const ensureStringUrl = url?.trim()?.length ? url : defaultUrl;

        try {
          const parsed = new URL(ensureStringUrl);
          if (friendlyOrderNumber) {
            parsed.searchParams.set('orderId', friendlyOrderNumber);
          }
          if (mongoId && friendlyOrderNumber !== mongoId) {
            parsed.searchParams.set('dbId', mongoId);
          }
          return parsed.toString();
        } catch {
          const separator = ensureStringUrl.includes('?') ? '&' : '?';
          const params = new URLSearchParams();
          if (friendlyOrderNumber) {
            params.set('orderId', friendlyOrderNumber);
          }
          if (mongoId && friendlyOrderNumber !== mongoId) {
            params.set('dbId', mongoId);
          }
          return `${ensureStringUrl}${separator}${params.toString()}`;
        }
      };

      const defaultSuccessUrl =
        data.successUrl || 'https://myhunter.ge/checkout/success';
      const defaultFailUrl =
        data.failUrl || 'https://myhunter.ge/checkout/fail';
      const successRedirectUrl = appendOrderParams(
        data.successUrl,
        defaultSuccessUrl,
      );
      const failRedirectUrl = appendOrderParams(data.failUrl, defaultFailUrl);

      // Fix floating-point precision issues for BOG API
      const unitPrice = parseFloat(data.product.unitPrice.toFixed(2));
      const totalPrice = parseFloat(data.product.totalPrice.toFixed(2));

      const basket = [
        {
          quantity: data.product.quantity,
          unit_price: unitPrice,
          product_id: data.product.productId,
          description: data.product.productName,
        },
      ];

      const payload = {
        callback_url: this.configService.get('BOG_CALLBACK_URL'),
        capture: 'automatic',
        external_order_id: externalOrderId,
        purchase_units: {
          currency: 'GEL',
          total_amount: totalPrice,
          basket,
        },
        payment_method: ['card'],
        ttl: 10,
        redirect_urls: {
          success: successRedirectUrl,
          fail: failRedirectUrl,
        },
      };

      const response = await axios.post<BogPaymentResponse>(
        'https://api.bog.ge/payments/v1/ecommerce/orders',
        payload,
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'Accept-Language': 'ka',
            'Idempotency-Key': uuidv4(),
          },
        },
      );

      return {
        order_id: response.data.id,
        redirect_url: response.data._links.redirect.href,
        token,
        uniqueId: externalOrderId,
      };
    } catch (error) {
      console.error('BOG Service Error:', error.message);
      throw error;
    }
  }

  /**
   * Bank of Georgia online installment (Payments API, payment_method
   * "bog_loan" by default, "bnpl" via BOG_INSTALLMENT_PAYMENT_METHOD).
   * The order total already includes the installment commission (see
   * INSTALLMENT_FEE_RATES in OrdersService). The loan type defaults to "zero"
   * (0% installment) and can be changed with BOG_INSTALLMENT_LOAN_TYPE.
   * Payment confirmation arrives through the regular BOG callback
   * (external_order_id -> updateOrderByExternalId).
   */
  async createInstallmentPayment(data: {
    orderId: string;
    successUrl?: string;
    failUrl?: string;
  }): Promise<{ redirectUrl: string; bogOrderId: string }> {
    const order = await this.ordersService.findById(data.orderId);

    if (!order) {
      throw new BadRequestException('Order not found');
    }
    if (order.isPaid) {
      throw new BadRequestException('Order is already paid');
    }
    if (order.status === 'cancelled') {
      throw new BadRequestException('Order is cancelled');
    }
    if (order.paymentMethod !== 'BogInstallment') {
      throw new BadRequestException(
        'Order payment method is not Bank of Georgia installment',
      );
    }

    const round = (value: number) =>
      Math.round((value + Number.EPSILON) * 100) / 100;
    const totalAmount = round(Number(order.totalPrice || 0));

    // "bog_loan" = online installment (default). "bnpl" = "ნაწილ-ნაწილ",
    // only used when BOG_INSTALLMENT_PAYMENT_METHOD=bnpl is set.
    const configuredMethod = this.configService.get<string>(
      'BOG_INSTALLMENT_PAYMENT_METHOD',
    );
    const bogPaymentMethod: 'bnpl' | 'bog_loan' =
      configuredMethod === 'bnpl' ? 'bnpl' : 'bog_loan';
    const limits = BOG_INSTALLMENT_LIMITS[bogPaymentMethod];
    const productName =
      bogPaymentMethod === 'bnpl'
        ? 'საქართველოს ბანკის ნაწილ-ნაწილ გადახდის'
        : 'საქართველოს ბანკის განვადების';

    if (totalAmount < limits.min) {
      throw new BadRequestException(
        `${productName} მინიმალური თანხაა ${limits.min} ₾`,
      );
    }
    if (totalAmount > limits.max) {
      throw new BadRequestException(
        `${productName} მაქსიმალური თანხაა ${limits.max} ₾`,
      );
    }

    const basket: Array<{
      quantity: number;
      unit_price: number;
      product_id: string;
      description: string;
    }> = (order.orderItems || []).map((item: any) => ({
      quantity: item.qty,
      unit_price: round(Number(item.price)),
      product_id: String(item.productId),
      description: item.name,
    }));

    const itemsTotal = round(
      basket.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    );
    // Shipping + installment commission go into one extra basket line so the
    // basket sums up to total_amount.
    const extraAmount = round(totalAmount - itemsTotal);
    if (extraAmount > 0) {
      basket.push({
        quantity: 1,
        unit_price: extraAmount,
        product_id: 'shipping-and-fee',
        description: 'მიწოდება და განვადების საკომისიო',
      });
    }

    const basketIsConsistent =
      basket.length > 0 &&
      extraAmount >= 0 &&
      basket.every((item) => item.quantity > 0 && item.unit_price > 0);
    const finalBasket = basketIsConsistent
      ? basket
      : [
          {
            quantity: 1,
            unit_price: totalAmount,
            product_id: order._id.toString(),
            description: `შეკვეთა #${order.orderNumber || order._id}`,
          },
        ];

    const friendlyOrderNumber =
      order.orderNumber || order._id.toString();
    const mongoId = order._id.toString();
    const withOrderParams = (url: string) => {
      try {
        const parsed = new URL(url);
        parsed.searchParams.set('orderId', friendlyOrderNumber);
        if (friendlyOrderNumber !== mongoId) {
          parsed.searchParams.set('dbId', mongoId);
        }
        return parsed.toString();
      } catch {
        return url;
      }
    };

    const externalOrderId = uuidv4();
    // BOG requires both type and month. Verified against the live API:
    // - "zero" is only allowed for bnpl ("bog_loan can not have type zero")
    // - bog_loan accepts "standard" (interest-bearing for the customer)
    // - bnpl ("ნაწილ-ნაწილ") is 4 equal parts
    const buildPayload = (method: 'bnpl' | 'bog_loan') => ({
      callback_url: this.configService.get('BOG_CALLBACK_URL'),
      capture: 'automatic',
      external_order_id: externalOrderId,
      purchase_units: {
        currency: 'GEL',
        total_amount: totalAmount,
        basket: finalBasket,
      },
      payment_method: [method],
      config: {
        loan: {
          type: method === 'bnpl' ? 'zero' : 'standard',
          // Preselected term; the customer can change it on the BOG page.
          month: method === 'bnpl' ? 4 : 6,
        },
      },
      ttl: 60,
      redirect_urls: {
        success: withOrderParams(
          data.successUrl || 'https://myhunter.ge/checkout/success',
        ),
        fail: withOrderParams(
          data.failUrl || 'https://myhunter.ge/checkout/fail',
        ),
      },
    });

    // With bnpl configured, try it first and fall back to the standard
    // installment if BOG has not enabled it for this merchant
    // ("Unable to configure payment method: bnpl").
    const attempts: Array<'bnpl' | 'bog_loan'> =
      bogPaymentMethod === 'bog_loan' ? ['bog_loan'] : ['bnpl', 'bog_loan'];

    // Persist the ids before redirecting so the callback can find the order.
    order.externalOrderId = externalOrderId;
    order.paymentResult = {
      id: externalOrderId,
      status: 'bog_installment_pending',
      update_time: new Date().toISOString(),
      // email_address is required by the schema; shippingDetails has no email.
      email_address:
        (order.user as any)?.email ||
        (order.shippingDetails as any)?.email ||
        'unknown@unknown.com',
    };
    await order.save();

    let token: string;
    try {
      token = await this.getToken();
    } catch {
      throw new BadRequestException(
        'საქართველოს ბანკის განვადება ვერ შეიქმნა. გთხოვთ სცადოთ მოგვიანებით.',
      );
    }

    for (const method of attempts) {
      try {
        const response = await axios.post<BogPaymentResponse>(
          'https://api.bog.ge/payments/v1/ecommerce/orders',
          buildPayload(method),
          {
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'Accept-Language': 'ka',
              'Idempotency-Key': uuidv4(),
            },
          },
        );

        order.bogOrderId = response.data.id;
        await order.save();

        return {
          redirectUrl: response.data._links.redirect.href,
          bogOrderId: response.data.id,
        };
      } catch (error) {
        const details = axios.isAxiosError(error)
          ? JSON.stringify(error.response?.data)
          : error instanceof Error
            ? error.message
            : String(error);
        console.error(`BOG installment error (${method}):`, details);

        const methodNotEnabled = details.includes(
          'Unable to configure payment method',
        );
        if (methodNotEnabled && method !== attempts[attempts.length - 1]) {
          console.warn(
            `BOG payment method "${method}" is not enabled for this merchant, trying the next one`,
          );
          continue;
        }

        throw new BadRequestException(
          'საქართველოს ბანკის განვადება ვერ შეიქმნა. გთხოვთ სცადოთ მოგვიანებით.',
        );
      }
    }

    throw new BadRequestException(
      'საქართველოს ბანკის განვადება ვერ შეიქმნა. გთხოვთ სცადოთ მოგვიანებით.',
    );
  }

  async getPaymentStatus(orderId: string): Promise<any> {
    const token = await this.getToken();
    const response = await axios.get(
      `https://api.bog.ge/payments/v1/receipt/${orderId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );
    return response.data;
  }

  async handlePaymentCallback(
    callbackData: any,
  ): Promise<{ success: boolean; message: string }> {
    try {
      console.log(
        'BOG Payment Callback received:',
        JSON.stringify(callbackData, null, 2),
      );

      const {
        external_order_id,
        order_status: { key: status },
        order_id,
      } = callbackData.body;

      if (!external_order_id && !order_id) {
        console.log('No order identifier found in callback data');
        return { success: false, message: 'No order identifier found' };
      }

      console.log(
        `Processing payment for external_order_id: ${external_order_id}, order_id: ${order_id}, status: ${status}`,
      );

      let paymentStatus;
      try {
        if (order_id) {
          console.log(`Fetching payment status for order_id: ${order_id}`);
          paymentStatus = await this.getPaymentStatus(order_id);
          console.log(
            'Payment status from BOG API:',
            JSON.stringify(paymentStatus, null, 2),
          );
        }
      } catch (error) {
        console.log(
          'Error fetching payment status from BOG API:',
          error.message,
        );
        paymentStatus = { status };
      }

      const isPaymentSuccessful =
        paymentStatus?.status === 'completed' || status === 'completed';

      console.log(
        `Payment successful: ${isPaymentSuccessful}, external_order_id: ${external_order_id}`,
      );

      if (isPaymentSuccessful && external_order_id) {
        try {
          const paymentResult = {
            id: order_id || external_order_id,
            status: paymentStatus?.status || status,
            update_time: new Date().toISOString(),
            email_address: paymentStatus?.email || 'unknown@unknown.com',
          };

          console.log(
            'Updating order with payment result:',
            JSON.stringify(paymentResult, null, 2),
          );

          await this.ordersService.updateOrderByExternalId(
            external_order_id,
            paymentResult,
          );

          console.log(
            `Order ${external_order_id} successfully updated with payment status`,
          );

          // Email notifications are sent in ordersService.updateOrderByExternalId
          // No need to send them here again

          return {
            success: true,
            message: 'Payment processed successfully and order updated',
          };
        } catch (error) {
          console.error(
            'Error updating order with payment result:',
            error.message,
          );
          return {
            success: false,
            message:
              'Payment successful but failed to update order: ' + error.message,
          };
        }
      } else {
        console.log(
          'Payment was not successful or external_order_id is missing',
        );
        return {
          success: false,
          message: 'Payment was not successful',
        };
      }
    } catch (error) {
      console.error('Error processing payment callback:', error.message);
      return {
        success: false,
        message: 'Error processing payment callback: ' + error.message,
      };
    }
  }

  async updateOrderWithExternalId(
    orderId: string,
    externalOrderId: string,
  ): Promise<void> {
    try {
      const order = await this.ordersService.findById(orderId);
      if (order) {
        order.externalOrderId = externalOrderId;
        await order.save();
      }
    } catch (error) {
      console.error('Error updating order with external ID:', error);
      throw error;
    }
  }

  async updateOrderWithBogIds(
    orderId: string,
    externalOrderId: string,
    bogOrderId: string,
  ): Promise<void> {
    try {
      const order = await this.ordersService.findById(orderId);
      if (order) {
        order.externalOrderId = externalOrderId;
        order.bogOrderId = bogOrderId;
        await order.save();
        const displayId = order.orderNumber || order.externalOrderId || orderId;
        console.log(
          `✅ Updated order ${displayId} (mongoId: ${orderId}) with externalOrderId: ${externalOrderId}, bogOrderId: ${bogOrderId}`,
        );
      }
    } catch (error) {
      console.error('Error updating order with BOG IDs:', error);
      throw error;
    }
  }

  async getOrderByExternalId(externalOrderId: string) {
    return this.ordersService.findByExternalOrderId(externalOrderId);
  }

  private async sendOrderConfirmationEmail(order: any) {
    try {
      // Prepare order data for email
      console.log('📧 Preparing customer email - Order data:', {
        user: order.user,
        hasUser: !!order.user,
        userEmail: order.user?.email,
        userName: order.user?.name,
      });

      const orderDisplayId =
        order.orderNumber || order.externalOrderId || order._id.toString();
      const orderLink = this.buildOrderLink(order);

      const orderData = {
        customerEmail: order.user?.email || null,
        orderId: orderDisplayId || order._id?.toString() || '',
        displayOrderId: orderDisplayId,
        orderLink,
        customerName: order.user?.name || 'Customer',
        items:
          order.orderItems?.map((item: any) => ({
            name: item.name,
            quantity: item.qty,
            price: item.price,
            size: item.size,
            color: item.color,
            ageGroup: item.ageGroup,
          })) || [],
        totalAmount: order.totalPrice || 0,
        shippingAddress: {
          firstName: order.shippingDetails?.firstName || '',
          lastName: order.shippingDetails?.lastName || '',
          address: order.shippingDetails?.address || '',
          city: order.shippingDetails?.city || '',
          postalCode: order.shippingDetails?.postalCode,
          phoneNumber: order.shippingDetails?.phoneNumber || '',
        },
        paymentMethod: order.paymentMethod || 'BOG',
        orderDate: new Date(order.createdAt || Date.now()).toLocaleDateString(
          'ka-GE',
          {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          },
        ),
      };

      // Only send email if we have customer email
      if (orderData.customerEmail) {
        await this.emailService.sendOrderConfirmationEmail(orderData);
      } else {
        console.log('No customer email found for order:', order._id);
      }
    } catch (error) {
      console.error('Error preparing order confirmation email:', error.message);
      throw error;
    }
  }

  private async sendAdminNotificationEmail(order: any) {
    try {
      const orderDisplayId =
        order.orderNumber || order.externalOrderId || order._id.toString();
      const orderLink = this.buildOrderLink(order);

      const orderData = {
        orderId: orderDisplayId || order._id?.toString() || '',
        displayOrderId: orderDisplayId,
        orderLink,
        customerName: order.user?.name || 'Customer',
        customerEmail: order.user?.email || 'N/A',
        customerPhone: order.shippingDetails?.phoneNumber || 'N/A',
        items:
          order.orderItems?.map((item: any) => ({
            name: item.name,
            quantity: item.qty,
            price: item.price,
            size: item.size,
            color: item.color,
            ageGroup: item.ageGroup,
          })) || [],
        totalAmount: order.totalPrice || 0,
        shippingAddress: {
          firstName: order.shippingDetails?.firstName || '',
          lastName: order.shippingDetails?.lastName || '',
          address: order.shippingDetails?.address || '',
          city: order.shippingDetails?.city || '',
          postalCode: order.shippingDetails?.postalCode,
          phoneNumber: order.shippingDetails?.phoneNumber || '',
        },
        paymentMethod: order.paymentMethod || 'BOG',
        orderDate: new Date(order.createdAt || Date.now()).toLocaleDateString(
          'ka-GE',
          {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          },
        ),
      };

      await this.emailService.sendAdminOrderNotification(orderData);
    } catch (error) {
      console.error('Error preparing admin notification email:', error.message);
      throw error;
    }
  }

  private buildOrderLink(order?: any): string | undefined {
    const baseUrlEnv = process.env.ALLOWED_ORIGINS;
    const baseUrl = baseUrlEnv?.split(',')[0]?.trim() || 'https://myhunter.ge';
    const orderIdentifier =
      typeof order === 'string'
        ? order
        : order?.orderNumber || order?._id?.toString();
    if (!orderIdentifier) {
      return undefined;
    }
    const normalizedBase = baseUrl.endsWith('/')
      ? baseUrl.slice(0, -1)
      : baseUrl;
    return `${normalizedBase}/orders/${orderIdentifier}`;
  }
}
