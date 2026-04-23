import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as orderService from '@/services/order.service';
import * as orderRepo from '@/services/database/order.repository';
import * as productRepo from '@/services/database/product.repository';
import { AppError } from '@/lib/errors';
import { CartItem } from '@/context/cart-context';

// Mock the repositories
vi.mock('@/services/database/order.repository');
vi.mock('@/services/database/product.repository');

describe('Order Service Integration Tests', () => {
  const mockCheckoutInput = {
    firstName: 'John',
    lastName: 'Doe',
    email: 'john@example.com',
    phone: '08123456789',
    address: 'Jl. Sudirman No. 1',
    city: 'Jakarta',
    postalCode: '12345'
  };

  const mockCartItem: CartItem = {
    id: 'prod-1',
    name: 'Luxury Tote',
    price: 1000000,
    quantity: 1,
    image: '/img.jpg',
    color: 'Black',
    slug: 'luxury-tote'
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should throw error if cart is empty', async () => {
    await expect(orderService.placeOrder(mockCheckoutInput, []))
      .rejects
      .toThrow('Cart is empty');
  });

  it('should throw error if product does not exist', async () => {
    vi.mocked(productRepo.decrementProductStocks).mockRejectedValue(
      new AppError('Product not found: prod-1', 404, 'PRODUCT_NOT_FOUND')
    );

    await expect(orderService.placeOrder(mockCheckoutInput, [mockCartItem]))
      .rejects
      .toThrow('Product not found');
  });

  it('should throw error if stock is insufficient', async () => {
    vi.mocked(productRepo.decrementProductStocks).mockRejectedValue(
      new AppError('Out of stock: Luxury Tote', 400, 'OUT_OF_STOCK')
    );

    await expect(orderService.placeOrder(mockCheckoutInput, [mockCartItem]))
      .rejects
      .toThrow('Out of stock');
  });

  it('should create order and return WhatsApp URL on success', async () => {
    // 1. Stock reservation succeeds
    vi.mocked(productRepo.decrementProductStocks).mockResolvedValue(undefined);

    // 2. Mock Order Creation
    const mockCreatedOrder = {
      id: 'ord-123',
      customerName: 'John Doe',
      customerEmail: 'john@example.com',
      customerPhone: '08123456789',
      address: 'Jl. Sudirman No. 1, Jakarta, 12345',
      subtotal: 1000000,
      shippingFee: 0,
      total: 1000000,
      paymentStatus: 'pending' as const,
      shippingStatus: 'idle' as const,
      trackingNumber: null,
      createdAt: new Date().toISOString()
    };
    vi.mocked(orderRepo.createOrder).mockResolvedValue(mockCreatedOrder);
    
    // 3. Mock Order Items Creation
    vi.mocked(orderRepo.createOrderItems).mockResolvedValue(undefined);

    // Act
    const result = await orderService.placeOrder(mockCheckoutInput, [mockCartItem]);

    // Assert
    expect(orderRepo.createOrder).toHaveBeenCalledTimes(1);
    expect(orderRepo.createOrderItems).toHaveBeenCalledTimes(1);
    expect(result.order).toEqual(mockCreatedOrder);
    expect(result.whatsappUrl).toContain('https://wa.me/');
    expect(result.whatsappUrl).toContain(encodeURIComponent('Luxury Tote (Black) x1'));
  });
});
