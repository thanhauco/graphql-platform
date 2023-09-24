/**
 * Products Subgraph Resolvers
 */

import { GraphQLContext, Role } from '../../common/types';
import { AuthorizationError } from '../../common/errors';

interface ProductRecord {
  id: string;
  sku: string;
  name: string;
  description?: string;
  price: { amount: number; currency: string; originalAmount?: number; discountPercent?: number };
  images: { url: string; alt?: string; width?: number; height?: number; isPrimary: boolean }[];
  categoryId: string;
  inventory: { quantity: number; reserved: number; lowStockThreshold: number };
  attributes: { name: string; value: string }[];
  averageRating?: number;
  reviewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
  parentId?: string;
}

// In-memory stores
const products = new Map<string, ProductRecord>();
const categories = new Map<string, CategoryRecord>();

// Seed categories
categories.set('cat-1', { id: 'cat-1', name: 'Electronics', slug: 'electronics', description: 'Electronic devices and gadgets' });
categories.set('cat-2', { id: 'cat-2', name: 'Clothing', slug: 'clothing', description: 'Fashion and apparel' });
categories.set('cat-3', { id: 'cat-3', name: 'Books', slug: 'books', description: 'Books and literature' });

// Seed products
products.set('prod-1', {
  id: 'prod-1',
  sku: 'ELEC-001',
  name: 'Wireless Headphones',
  description: 'Premium noise-canceling wireless headphones',
  price: { amount: 299.99, currency: 'USD', originalAmount: 349.99, discountPercent: 15 },
  images: [{ url: '/images/headphones.jpg', alt: 'Wireless Headphones', isPrimary: true }],
  categoryId: 'cat-1',
  inventory: { quantity: 150, reserved: 12, lowStockThreshold: 20 },
  attributes: [{ name: 'Color', value: 'Black' }, { name: 'Battery Life', value: '30 hours' }],
  averageRating: 4.7,
  reviewCount: 234,
  createdAt: new Date('2023-06-01'),
  updatedAt: new Date('2023-09-15'),
});

products.set('prod-2', {
  id: 'prod-2',
  sku: 'BOOK-001',
  name: 'The Art of Software Design',
  description: 'A comprehensive guide to software architecture',
  price: { amount: 49.99, currency: 'USD' },
  images: [{ url: '/images/book.jpg', alt: 'Software Design Book', isPrimary: true }],
  categoryId: 'cat-3',
  inventory: { quantity: 500, reserved: 0, lowStockThreshold: 50 },
  attributes: [{ name: 'Format', value: 'Hardcover' }, { name: 'Pages', value: '420' }],
  averageRating: 4.9,
  reviewCount: 89,
  createdAt: new Date('2023-02-15'),
  updatedAt: new Date('2023-08-20'),
});

export const resolvers = {
  Query: {
    product: (_: unknown, { id }: { id: string }) => {
      return products.get(id);
    },

    products: (
      _: unknown,
      args: { search?: string; category?: string; minPrice?: number; maxPrice?: number; inStock?: boolean; first: number; after?: string }
    ) => {
      let filtered = Array.from(products.values());

      // Apply filters
      if (args.search) {
        const searchLower = args.search.toLowerCase();
        filtered = filtered.filter(p => 
          p.name.toLowerCase().includes(searchLower) || 
          p.description?.toLowerCase().includes(searchLower)
        );
      }
      if (args.category) {
        filtered = filtered.filter(p => p.categoryId === args.category);
      }
      if (args.minPrice !== undefined) {
        filtered = filtered.filter(p => p.price.amount >= args.minPrice!);
      }
      if (args.maxPrice !== undefined) {
        filtered = filtered.filter(p => p.price.amount <= args.maxPrice!);
      }
      if (args.inStock !== undefined) {
        filtered = filtered.filter(p => {
          const available = p.inventory.quantity - p.inventory.reserved;
          return args.inStock ? available > 0 : available === 0;
        });
      }

      // Pagination
      let startIndex = 0;
      if (args.after) {
        const afterIndex = filtered.findIndex(p => p.id === args.after);
        if (afterIndex !== -1) startIndex = afterIndex + 1;
      }

      const slice = filtered.slice(startIndex, startIndex + args.first);
      const edges = slice.map(product => ({ node: product, cursor: product.id }));

      return {
        edges,
        pageInfo: {
          hasNextPage: startIndex + args.first < filtered.length,
          hasPreviousPage: startIndex > 0,
          startCursor: edges[0]?.cursor,
          endCursor: edges[edges.length - 1]?.cursor,
        },
        totalCount: filtered.length,
      };
    },

    categories: () => Array.from(categories.values()),

    featuredProducts: (_: unknown, { limit }: { limit: number }) => {
      return Array.from(products.values())
        .sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0))
        .slice(0, limit);
    },
  },

  Mutation: {
    createProduct: (_: unknown, { input }: { input: any }, context: GraphQLContext) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can create products');
      }

      const id = `prod-${Date.now()}`;
      const product: ProductRecord = {
        id,
        sku: input.sku,
        name: input.name,
        description: input.description,
        price: input.price,
        images: input.images || [],
        categoryId: input.categoryId,
        inventory: { 
          quantity: input.inventory.quantity, 
          reserved: 0, 
          lowStockThreshold: input.inventory.lowStockThreshold || 10 
        },
        attributes: input.attributes || [],
        reviewCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      products.set(id, product);
      return product;
    },

    updateProduct: (_: unknown, { id, input }: { id: string; input: any }, context: GraphQLContext) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can update products');
      }

      const product = products.get(id);
      if (!product) throw new Error('Product not found');

      // Update fields
      if (input.name) product.name = input.name;
      if (input.description) product.description = input.description;
      if (input.price) product.price = input.price;
      if (input.categoryId) product.categoryId = input.categoryId;
      if (input.images) product.images = input.images;
      if (input.attributes) product.attributes = input.attributes;
      product.updatedAt = new Date();

      return product;
    },

    deleteProduct: (_: unknown, { id }: { id: string }, context: GraphQLContext) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can delete products');
      }
      return products.delete(id);
    },

    updateInventory: (_: unknown, { productId, quantity }: { productId: string; quantity: number }, context: GraphQLContext) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can update inventory');
      }

      const product = products.get(productId);
      if (!product) throw new Error('Product not found');

      // BUG: Should validate quantity is non-negative
      product.inventory.quantity = quantity;
      product.updatedAt = new Date();
      return product;
    },
  },

  Product: {
    __resolveReference: (reference: { id: string }) => products.get(reference.id),
    
    category: (product: ProductRecord) => categories.get(product.categoryId),
    
    inventory: (product: ProductRecord) => ({
      ...product.inventory,
      available: product.inventory.quantity - product.inventory.reserved,
      isLowStock: (product.inventory.quantity - product.inventory.reserved) <= product.inventory.lowStockThreshold,
      isOutOfStock: (product.inventory.quantity - product.inventory.reserved) <= 0,
    }),
  },

  Category: {
    __resolveReference: (reference: { id: string }) => categories.get(reference.id),
    
    products: (category: CategoryRecord, { first }: { first: number }) => {
      return Array.from(products.values())
        .filter(p => p.categoryId === category.id)
        .slice(0, first);
    },
  },
};
