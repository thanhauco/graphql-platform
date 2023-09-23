/**
 * Users Subgraph Resolvers
 */

import { GraphQLContext, UserContext, Role } from '../../common/types';
import { AuthorizationError, AuthenticationError } from '../../common/errors';

// In-memory user store (would be database in production)
const users = new Map<string, UserRecord>();

interface UserRecord {
  id: string;
  email: string;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  role: 'ADMIN' | 'MODERATOR' | 'USER' | 'GUEST';
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
  createdAt: Date;
  lastActiveAt?: Date;
  preferences: {
    theme: 'LIGHT' | 'DARK' | 'SYSTEM';
    language: string;
    timezone: string;
    notifications: {
      email: boolean;
      push: boolean;
      sms: boolean;
      marketing: boolean;
    };
  };
}

// Seed some test data
users.set('user-1', {
  id: 'user-1',
  email: 'admin@example.com',
  username: 'admin',
  displayName: 'System Administrator',
  role: 'ADMIN',
  status: 'ACTIVE',
  createdAt: new Date('2023-01-15'),
  lastActiveAt: new Date(),
  preferences: {
    theme: 'DARK',
    language: 'en',
    timezone: 'America/New_York',
    notifications: { email: true, push: true, sms: false, marketing: false },
  },
});

users.set('user-2', {
  id: 'user-2',
  email: 'john@example.com',
  username: 'johndoe',
  displayName: 'John Doe',
  role: 'USER',
  status: 'ACTIVE',
  createdAt: new Date('2023-03-20'),
  preferences: {
    theme: 'LIGHT',
    language: 'en',
    timezone: 'Europe/London',
    notifications: { email: true, push: false, sms: false, marketing: true },
  },
});

export const resolvers = {
  Query: {
    me: (_: unknown, __: unknown, context: GraphQLContext) => {
      if (!context.user) {
        throw new AuthenticationError('Must be logged in to query current user');
      }
      return users.get(context.user.userId);
    },

    user: (_: unknown, { id }: { id: string }) => {
      return users.get(id);
    },

    users: (_: unknown, { first, after }: { first: number; after?: string }) => {
      const allUsers = Array.from(users.values());
      let startIndex = 0;
      
      if (after) {
        const afterIndex = allUsers.findIndex(u => u.id === after);
        if (afterIndex !== -1) {
          startIndex = afterIndex + 1;
        }
      }

      const slice = allUsers.slice(startIndex, startIndex + first);
      const edges = slice.map(user => ({
        node: user,
        cursor: user.id,
      }));

      return {
        edges,
        pageInfo: {
          hasNextPage: startIndex + first < allUsers.length,
          hasPreviousPage: startIndex > 0,
          startCursor: edges[0]?.cursor,
          endCursor: edges[edges.length - 1]?.cursor,
        },
        totalCount: allUsers.length,
      };
    },
  },

  Mutation: {
    updateProfile: (
      _: unknown,
      { input }: { input: any },
      context: GraphQLContext
    ) => {
      if (!context.user) {
        throw new AuthenticationError();
      }

      const user = users.get(context.user.userId);
      if (!user) {
        throw new Error('User not found');
      }

      // BUG: Not updating the user correctly - overwrites entire preferences
      if (input.displayName) user.displayName = input.displayName;
      if (input.avatarUrl) user.avatarUrl = input.avatarUrl;
      if (input.preferences) {
        user.preferences = input.preferences; // BUG: should merge, not replace
      }

      return user;
    },

    changeUserRole: (
      _: unknown,
      { userId, role }: { userId: string; role: string },
      context: GraphQLContext
    ) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can change user roles');
      }

      const user = users.get(userId);
      if (!user) {
        throw new Error('User not found');
      }

      user.role = role as UserRecord['role'];
      return user;
    },

    deactivateUser: (
      _: unknown,
      { userId }: { userId: string },
      context: GraphQLContext
    ) => {
      if (!context.user || !context.user.roles.includes(Role.ADMIN)) {
        throw new AuthorizationError('Only admins can deactivate users');
      }

      const user = users.get(userId);
      if (!user) {
        return false;
      }

      user.status = 'INACTIVE';
      return true;
    },
  },

  User: {
    __resolveReference: (reference: { id: string }) => {
      return users.get(reference.id);
    },
  },
};
