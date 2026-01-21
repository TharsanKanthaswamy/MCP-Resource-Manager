import { Response, NextFunction } from 'express';
import { AuthRequest } from './types.js';
import { verifyToken } from './jwt.js';
import pool from '../database.js';

// ============================================
// PUBLIC ENDPOINTS (skip authentication)
// ============================================

const PUBLIC_ENDPOINTS = [
    '/api/chat',
    '/api/admin/users',
    '/health',
    '/api/auth/login',
    '/api/auth/logout'
];

/**
 * Check if a path is public (doesn't require authentication)
 */
function isPublicEndpoint(path: string): boolean {
    return PUBLIC_ENDPOINTS.some(endpoint => path.startsWith(endpoint));
}

// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================

/**
 * Middleware to authenticate requests using JWT from cookies
 * Attaches user object to req.user if authenticated
 */
export async function authenticateToken(
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> {
    // Skip authentication for public endpoints
    if (isPublicEndpoint(req.path)) {
        return next();
    }

    try {
        // Get token from cookie
        const token = req.cookies?.auth_token;

        if (!token) {
            res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'No authentication token provided'
            });
            return;
        }

        // Verify token
        const payload = verifyToken(token);

        // Look up user in database
        const result = await pool.query(`
            SELECT 
                id,
                user_id,
                username,
                email,
                password_hash,
                role,
                must_change_password,
                last_login,
                is_active,
                created_at,
                updated_at
            FROM users
            WHERE user_id = $1 AND is_active = true
        `, [payload.userId]);

        if (result.rows.length === 0) {
            res.status(403).json({
                success: false,
                error: 'User not found or inactive',
                message: 'Invalid authentication credentials'
            });
            return;
        }

        const user = result.rows[0];

        // Attach user to request
        req.user = user;

        // Debug logging
        console.log(`🔍 Auth check: path="${req.path}", originalUrl="${req.originalUrl}", must_change=${user.must_change_password}`);

        // Check if password change required (EXCEPT on change-password endpoints and /api/auth/me)
        // Use originalUrl to ensure we match the full path including prefixes
        if (user.must_change_password &&
            !req.originalUrl.includes('/change-password') &&
            !req.originalUrl.includes('/api/auth/me')) {

            console.log(`❌ Blocking access to "${req.originalUrl}" - password change required`);
            res.status(403).json({
                success: false,
                error: 'Password change required',
                mustChangePassword: true,
                redirect: '/change-password.html'
            });
            return;
        }

        console.log(`✅ Allowing access to "${req.originalUrl}"`);

        next();

    } catch (error: any) {
        console.error('Authentication error:', error);
        res.status(403).json({
            success: false,
            error: 'Invalid token',
            message: error.message || 'Authentication failed'
        });
    }
}

// ============================================
// ROLE-BASED AUTHORIZATION MIDDLEWARE
// ============================================

/**
 * Middleware factory to require specific roles
 * @param allowedRoles - Array of roles that are allowed to access the endpoint
 * @returns Middleware function
 */
export function requireRole(allowedRoles: string[]) {
    return (req: AuthRequest, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'You must be logged in to access this resource'
            });
            return;
        }

        if (!allowedRoles.includes(req.user.role)) {
            res.status(403).json({
                success: false,
                error: 'Insufficient permissions',
                message: `This resource requires one of the following roles: ${allowedRoles.join(', ')}`
            });
            return;
        }

        next();
    };
}
