/**
 * Orders Subgraph Resolvers
 */

import { GraphQLContext, Role } from '../../common/types';
import { AuthenticationError, AuthorizationError } from '../../common/errors';

interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  items: OrderItemRecord[];
  status: 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';
  shipping: {
    address: { line1: string; line2?: string; city: string; state: string; postalCode: string; country: string };
    method: 'STANDARD' | 'EXPRESS' | 'OVERNIGHT' | 'PICKUP';
    trackingNumber?: string;
    estimatedDelivery?: Date;
    actualDelivery?: Date;
  };
  payment: {
    method: 'CREDIT_CARD' | 'PAYPAL' | 'BANK_TRANSFER' | 'CRYPTO';
    status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
    transactionId?: string;
    paidAt?: Date;
  };
  totals: { subtotal: number; shipping: number; tax: number; discount: number; total: number };
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface OrderItemRecord {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  review?: { rating: number; title?: string; comment?: string; createdAt: Date };
}

// In-memory store
const orders = new Map<string, OrderRecord>();

// Seed sample orders
orders.set('order-1', {
  id: 'order-1',
  orderNumber: 'ORD-2023-001',
  userId: 'user-2',
  items: [
    { id: 'item-1', productId: 'prod-1', quantity: 1, unitPrice: 299.99 },
    { id: 'item-2', productId: 'prod-2', quantity: 2, unitPrice: 49.99 },
  ],
  status: 'DELIVERED',
  shipping: {
    address: { line1: '123 Main St', city: 'New York', state: 'NY', postalCode: '10001', country: 'USA' },
    method: 'EXPRESS',
    trackingNumber: 'TRK123456789',
    estimatedDelivery: new Date('2023-09-20'),
    actualDelivery: new Date('2023-09-19'),
  },
  payment: { method: 'CREDIT_CARD', status: 'COMPLETED', transactionId: 'txn_abc123', paidAt: new Date('2023-09-15') },
  totals: { subtotal: 399.97, shipping: 15.00, tax: 33.00, discount: 0, total: 447.97 },
  createdAt: new Date('2023-09-15'),
  updatedAt: new Date('2023-09-19'),
});

let orderCounter = 2;

function generateOrderNumber(): string {
  return `ORD-2023-${String(orderCounter++).padStart(3, '0')}`;
}

export const resolvers = {
  Query: {
    order: (_: unknown, { id }: { id: string }, context: GraphQLContext) => {
      const order = orders.get(id);
      if (!order) return null;
      
      // Check authorization - user can only see their own orders unless admin
      if (context.user && order.userId !== context.user.userId && !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Cannot access orders belonging to other users');
      }
      return order;
    },

    myOrders: (_: unknown, { status, first, after }: { status?: string; first: number; after?: string }, context: GraphQLContext) => {
      if (!context.user) {
        throw new AuthenticationError('Must be logged in to view orders');
      }

      let userOrders = Array.from(orders.values()).filter(o => o.userId === context.user!.userId);
      
      if (status) {
        userOrders = userOrders.filter(o => o.status === status);
      }

      // Pagination
      let startIndex = 0;
      if (after) {
        const afterIndex = userOrders.findIndex(o => o.id === after);
        if (afterIndex !== -1) startIndex = afterIndex + 1;
      }

      const slice = userOrders.slice(startIndex, startIndex + first);
      const edges = slice.map(order => ({ node: order, cursor: order.id }));

      return {
        edges,
        pageInfo: {
          hasNextPage: startIndex + first < userOrders.length,
          hasPreviousPage: startIndex > 0,
          startCursor: edges[0]?.cursor,
          endCursor: edges[edges.length - 1]?.cursor,
        },
        totalCount: userOrders.length,
      };
    },

    orders: (
      _: unknown,
      args: { userId?: string; status?: string; dateFrom?: Date; dateTo?: Date; first: number; after?: string },
      context: GraphQLContext
    ) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can view all orders');
      }

      let allOrders = Array.from(orders.values());

      // Apply filters
      if (args.userId) allOrders = allOrders.filter(o => o.userId === args.userId);
      if (args.status) allOrders = allOrders.filter(o => o.status === args.status);
      if (args.dateFrom) allOrders = allOrders.filter(o => o.createdAt >= args.dateFrom!);
      if (args.dateTo) allOrders = allOrders.filter(o => o.createdAt <= args.dateTo!);

      // Pagination
      let startIndex = 0;
      if (args.after) {
        const afterIndex = allOrders.findIndex(o => o.id === args.after);
        if (afterIndex !== -1) startIndex = afterIndex + 1;
      }

      const slice = allOrders.slice(startIndex, startIndex + args.first);
      const edges = slice.map(order => ({ node: order, cursor: order.id }));

      return {
        edges,
        pageInfo: {
          hasNextPage: startIndex + args.first < allOrders.length,
          hasPreviousPage: startIndex > 0,
          startCursor: edges[0]?.cursor,
          endCursor: edges[edges.length - 1]?.cursor,
        },
        totalCount: allOrders.length,
      };
    },
  },

  Mutation: {
    createOrder: (_: unknown, { input }: { input: any }, context: GraphQLContext) => {
      if (!context.user) {
        throw new AuthenticationError('Must be logged in to create orders');
      }

      const orderId = `order-${Date.now()}`;
      const items = input.items.map((item: any, index: number) => ({
        id: `item-${orderId}-${index}`,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: 0, // BUG: Should fetch from product service
      }));

      // BUG: Not calculating totals correctly
      const order: OrderRecord = {
        id: orderId,
        orderNumber: generateOrderNumber(),
        userId: context.user.userId,
        items,
        status: 'PENDING',
        shipping: {
          address: input.shipping.address,
          method: input.shipping.method,
        },
        payment: {
          method: input.payment.method,
          status: 'PENDING',
        },
        totals: {
          subtotal: 0, // BUG: Should be calculated
          shipping: 0,
          tax: 0,
          discount: 0,
          total: 0,
        },
        notes: input.notes,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      orders.set(orderId, order);
      return order;
    },

    updateOrderStatus: (_: unknown, { orderId, status }: { orderId: string; status: string }, context: GraphQLContext) => {
      if (!context.user) {
        throw new AuthenticationError();
      }

      const order = orders.get(orderId);
      if (!order) throw new Error('Order not found');

      // Check authorization
      if (order.userId !== context.user.userId && !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Cannot modify orders belonging to other users');
      }

      order.status = status as OrderRecord['status'];
      order.updatedAt = new Date();
      return order;
    },

    cancelOrder: (_: unknown, { orderId, reason }: { orderId: string; reason?: string }, context: GraphQLContext) => {
      if (!context.user) {
        throw new AuthenticationError();
      }

      const order = orders.get(orderId);
      if (!order) throw new Error('Order not found');

      if (order.userId !== context.user.userId && !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Cannot cancel orders belonging to other users');
      }

      // BUG: Should check if order can be cancelled (not already shipped/delivered)
      order.status = 'CANCELLED';
      if (reason) order.notes = (order.notes ? order.notes + '\n' : '') + `Cancellation reason: ${reason}`;
      order.updatedAt = new Date();
      return order;
    },

    addOrderReview: (
      _: unknown,
      { orderId, productId, review }: { orderId: string; productId: string; review: any },
      context: GraphQLContext
    ) => {
      if (!context.user) {
        throw new AuthenticationError();
      }

      const order = orders.get(orderId);
      if (!order) throw new Error('Order not found');

      if (order.userId !== context.user.userId) {
        throw new AuthorizationError('Can only review your own orders');
      }

      const item = order.items.find(i => i.productId === productId);
      if (!item) throw new Error('Product not found in order');

      item.review = {
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        createdAt: new Date(),
      };

      return item;
    },
  },

  Order: {
    __resolveReference: (reference: { id: string }) => orders.get(reference.id),
    
    user: (order: OrderRecord) => ({ __typename: 'User', id: order.userId }),
    
    items: (order: OrderRecord) => order.items.map(item => ({
      ...item,
      totalPrice: item.unitPrice * item.quantity,
      product: { __typename: 'Product', id: item.productId },
    })),
  },

  User: {
    orders: (user: { id: string }, { first }: { first: number }) => {
      return Array.from(orders.values())
        .filter(o => o.userId === user.id)
        .slice(0, first);
    },
  },
};
