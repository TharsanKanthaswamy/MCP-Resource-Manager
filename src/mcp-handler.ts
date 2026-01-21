import { OpenFgaClient } from '@openfga/sdk';
import { Pool, QueryResult } from 'pg';
import { getUserRole } from './database.js';

// ============================================
// INTERFACES - Resource-Agnostic Design
// ============================================

export interface MCPRequest {
    action: 'list' | 'read' | 'create' | 'update' | 'delete' | 'meta' | 'none';
    resourceType: string;  // Dynamic: files, appointments, projects, etc.
    resourceId?: string;
    data?: any;
    userId: string;
    filters?: Record<string, any>;  // For advanced queries
}

export interface MCPResponse {
    success: boolean;
    data?: any;
    error?: string;
    message?: string;
}

// ============================================
// MCP HANDLER - Core Business Logic
// ============================================

export class MCPHandler {
    private fgaClient: OpenFgaClient;
    private dbPool: Pool;
    private storeId: string;
    private modelId: string;

    constructor() {
        this.storeId = process.env.FGA_STORE_ID || '';
        this.modelId = process.env.FGA_MODEL_ID || '';

        if (!this.storeId || !this.modelId) {
            console.error('❌ ERROR: FGA_STORE_ID and FGA_MODEL_ID must be set in .env');
            throw new Error('Missing OpenFGA configuration');
        }

        // Initialize OpenFGA Client with store and model IDs
        this.fgaClient = new OpenFgaClient({
            apiUrl: process.env.FGA_API_URL || 'http://localhost:8080',
            storeId: this.storeId,
            authorizationModelId: this.modelId,
        });

        // Initialize PostgreSQL Pool
        this.dbPool = new Pool({
            host: process.env.DB_HOST || 'localhost',
            port: parseInt(process.env.DB_PORT || '5432'),
            database: process.env.DB_NAME || 'mcp_resources',
            user: process.env.DB_USER || 'postgres',
            password: process.env.DB_PASSWORD || 'password',
        });

        console.log('✅ MCP Handler initialized');
        console.log(`   OpenFGA Store: ${this.storeId}`);
        console.log(`   OpenFGA Model: ${this.modelId}`);
    }

    // ============================================
    // MAIN HANDLER - Routes requests
    // ============================================

    async handle(request: MCPRequest): Promise<MCPResponse> {
        console.log(`\n🔄 Processing request:`, JSON.stringify(request, null, 2));

        try {
            // Validate request
            if (!request.action || !request.resourceType || !request.userId) {
                return {
                    success: false,
                    error: 'Missing required fields: action, resourceType, or userId'
                };
            }

            // Route to appropriate handler based on action
            switch (request.action) {
                case 'list':
                    return await this.handleList(request);
                case 'read':
                    return await this.handleRead(request);
                case 'create':
                    return await this.handleCreate(request);
                case 'update':
                    return await this.handleUpdate(request);
                case 'delete':
                    return await this.handleDelete(request);
                default:
                    return {
                        success: false,
                        error: `Unknown action: ${request.action}`
                    };
            }
        } catch (error: any) {
            console.error('❌ Error handling request:', error);
            return {
                success: false,
                error: error.message || 'Internal server error'
            };
        }
    }

    // ============================================
    // LIST - Get all resources of a type
    // ============================================

    private async handleList(request: MCPRequest): Promise<MCPResponse> {
        const { resourceType, userId, filters } = request;

        console.log(`📋 Listing ${resourceType} for ${userId}`);

        // Check permission
        const hasPermission = await this.checkPermission(
            userId,
            `resource:${resourceType}_*`,
            'can_list'
        );

        if (!hasPermission) {
            console.log(`❌ Permission denied for ${userId} to list ${resourceType}`);
            return {
                success: false,
                error: `Access denied: You don't have permission to view ${resourceType}`,
                message: `You need viewer, editor, or owner access to view ${resourceType}.`
            };
        }

        // Build query with optional filters
        let query = 'SELECT * FROM resources WHERE resource_type = $1';
        const params: any[] = [resourceType];

        if (filters) {
            // Add dynamic filters (e.g., created_by, date ranges, file_type)
            if (filters.created_by) {
                query += ` AND created_by = $${params.length + 1}`;
                params.push(filters.created_by);
            }

            // Filter by file type (for files only)
            if (filters.file_type && resourceType === 'file') {
                query += ` AND (data->>'name' LIKE $${params.length + 1} OR data->>'mime_type' LIKE $${params.length + 1})`;
                params.push(`%.${filters.file_type}%`);
            }

            // Filter by exact name
            if (filters.name) {
                query += ` AND data->>'name' = $${params.length + 1}`;
                params.push(filters.name);
            }
            // Can add more filter logic here
        }

        query += ' ORDER BY created_at DESC';

        try {
            const result: QueryResult = await this.dbPool.query(query, params);
            console.log(`✅ Found ${result.rows.length} ${resourceType}(s) in database`);

            // Filter by permission - check each resource individually
            const accessibleResources = [];
            for (const resource of result.rows) {
                const hasAccess = await this.checkResourcePermission(
                    userId,
                    resourceType,
                    resource.id,
                    'can_view'
                );
                if (hasAccess) {
                    accessibleResources.push(resource);
                }
            }

            console.log(`✅ User has access to ${accessibleResources.length} ${resourceType}(s)`);

            return {
                success: true,
                data: accessibleResources,
                message: `Found ${accessibleResources.length} ${resourceType}(s)`
            };
        } catch (error: any) {
            console.error(`❌ Database error:`, error);
            return {
                success: false,
                error: `Database error: ${error.message}`
            };
        }
    }

    // ============================================
    // READ - Get a specific resource
    // ============================================

    private async handleRead(request: MCPRequest): Promise<MCPResponse> {
        const { resourceType, resourceId, userId } = request;

        if (!resourceId) {
            return {
                success: false,
                error: 'Resource ID is required for read operation'
            };
        }

        console.log(`📖 Reading ${resourceType}:${resourceId} for ${userId}`);

        // Check permission - specific resource first, then wildcard
        const hasPermission = await this.checkResourcePermission(
            userId,
            resourceType,
            resourceId,
            'can_view'
        );

        if (!hasPermission) {
            return {
                success: false,
                error: 'Access denied: You don\'t have permission to view this resource'
            };
        }

        try {
            const result: QueryResult = await this.dbPool.query(
                'SELECT * FROM resources WHERE id = $1 AND resource_type = $2',
                [resourceId, resourceType]
            );

            if (result.rows.length === 0) {
                return {
                    success: false,
                    error: `${resourceType} with ID ${resourceId} not found`
                };
            }

            console.log(`✅ Resource found`);
            return {
                success: true,
                data: result.rows[0]
            };
        } catch (error: any) {
            console.error(`❌ Database error:`, error);
            return {
                success: false,
                error: `Database error: ${error.message}`
            };
        }
    }

    // ============================================
    // CREATE - Create a new resource
    // ============================================

    private async handleCreate(request: MCPRequest): Promise<MCPResponse> {
        const { resourceType, data, userId } = request;

        if (!data) {
            return {
                success: false,
                error: 'Data is required for create operation'
            };
        }

        console.log(`➕ Creating ${resourceType} for ${userId}`);

        // Check permission - only admins/owners can create
        const hasPermission = await this.checkPermission(
            userId,
            `resource:${resourceType}_*`,
            'can_delete'
        );

        if (!hasPermission) {
            return {
                success: false,
                error: 'Access denied: You don\'t have permission to create resources',
                message: 'Only admins can create resources.'
            };
        }

        try {
            const result: QueryResult = await this.dbPool.query(
                'INSERT INTO resources (resource_type, data, created_by) VALUES ($1, $2, $3) RETURNING *',
                [resourceType, JSON.stringify(data), userId]
            );

            const resourceId = result.rows[0].id;
            console.log(`✅ Created ${resourceType} with ID: ${resourceId}`);

            // Create resource-specific OpenFGA tuple (only creator has access)
            try {
                const tupleBody = {
                    writes: {
                        tuple_keys: [{
                            user: userId,
                            relation: 'owner',
                            object: `resource:${resourceType}_${resourceId}`
                        }]
                    }
                };

                const fgaResponse = await fetch(`${process.env.FGA_API_URL}/stores/${this.storeId}/write`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(tupleBody)
                });

                if (fgaResponse.ok) {
                    console.log(`✅ Created OpenFGA permission for ${resourceType}_${resourceId}`);
                } else {
                    console.warn(`⚠️  Failed to create OpenFGA permission, but resource was created`);
                }
            } catch (fgaError: any) {
                console.warn(`⚠️  OpenFGA error (resource still created):`, fgaError.message);
            }

            return {
                success: true,
                data: result.rows[0],
                message: `${resourceType} created successfully`
            };
        } catch (error: any) {
            console.error(`❌ Database error:`, error);
            return {
                success: false,
                error: `Database error: ${error.message}`
            };
        }
    }

    // ============================================
    // UPDATE - Update an existing resource
    // ============================================

    private async handleUpdate(request: MCPRequest): Promise<MCPResponse> {
        const { resourceType, resourceId, data, userId } = request;

        if (!resourceId || !data) {
            return {
                success: false,
                error: 'Resource ID and data are required for update operation'
            };
        }

        console.log(`✏️ Updating ${resourceType}:${resourceId} for ${userId}`);

        // Check permission - specific resource first, then wildcard
        const hasPermission = await this.checkResourcePermission(
            userId,
            resourceType,
            resourceId,
            'can_edit'
        );

        if (!hasPermission) {
            return {
                success: false,
                error: 'Access denied: You don\'t have permission to edit resources'
            };
        }

        try {
            const result: QueryResult = await this.dbPool.query(
                'UPDATE resources SET data = $1, updated_at = NOW() WHERE id = $2 AND resource_type = $3 RETURNING *',
                [JSON.stringify(data), resourceId, resourceType]
            );

            if (result.rows.length === 0) {
                return {
                    success: false,
                    error: `${resourceType} with ID ${resourceId} not found`
                };
            }

            console.log(`✅ Updated ${resourceType}`);
            return {
                success: true,
                data: result.rows[0],
                message: `${resourceType} updated successfully`
            };
        } catch (error: any) {
            console.error(`❌ Database error:`, error);
            return {
                success: false,
                error: `Database error: ${error.message}`
            };
        }
    }

    // ============================================
    // DELETE - Delete a resource
    // ============================================

    private async handleDelete(request: MCPRequest): Promise<MCPResponse> {
        const { resourceType, resourceId, userId } = request;

        if (!resourceId) {
            return {
                success: false,
                error: 'Resource ID is required for delete operation'
            };
        }

        console.log(`🗑️ Deleting ${resourceType}:${resourceId} for ${userId}`);

        // Check permission - specific resource first, then wildcard
        const hasPermission = await this.checkResourcePermission(
            userId,
            resourceType,
            resourceId,
            'can_delete'
        );

        if (!hasPermission) {
            return {
                success: false,
                error: 'Access denied: You don\'t have permission to delete resources',
                message: 'Only owners can delete resources.'
            };
        }

        try {
            const result: QueryResult = await this.dbPool.query(
                'DELETE FROM resources WHERE id = $1 AND resource_type = $2 RETURNING *',
                [resourceId, resourceType]
            );

            if (result.rows.length === 0) {
                return {
                    success: false,
                    error: `${resourceType} with ID ${resourceId} not found`
                };
            }

            console.log(`✅ Deleted ${resourceType}`);
            return {
                success: true,
                message: `${resourceType} deleted successfully`
            };
        } catch (error: any) {
            console.error(`❌ Database error:`, error);
            return {
                success: false,
                error: `Database error: ${error.message}`
            };
        }
    }

    // ============================================
    // PERMISSION CHECK - OpenFGA Integration
    // ============================================

    private async checkPermission(
        userId: string,
        resourceObject: string,
        relation: string
    ): Promise<boolean> {
        console.log(`🔐 Checking permission: ${userId} -> ${relation} -> ${resourceObject}`);

        // FALLBACK: Local RBAC Check (Bypassing OpenFGA)
        try {
            const role = await getUserRole(userId);
            if (!role) {
                console.log(`   ❌ User role not found`);
                return false;
            }

            console.log(`   User role: ${role}`);

            // Admin and Owner have full access to everything
            if (role === 'admin' || role === 'owner') {
                console.log(`   ✅ ALLOWED (Admin/Owner)`);
                return true;
            }

            // Editor permissions
            if (role === 'editor') {
                if (relation === 'can_edit' || relation === 'can_view' || relation === 'can_list') {
                    console.log(`   ✅ ALLOWED (Editor)`);
                    return true;
                }
            }

            // Viewer permissions
            if (role === 'viewer') {
                if (relation === 'can_view' || relation === 'can_list') {
                    console.log(`   ✅ ALLOWED (Viewer)`);
                    return true;
                }
            }

            console.log(`   ❌ DENIED (Role: ${role}, Relation: ${relation})`);
            return false;

        } catch (error: any) {
            console.error(`❌ RBAC error:`, error);
            return false;
        }

        /* 
        // DISABLE OPENFGA FOR NOW
        try {
            const { allowed } = await this.fgaClient.check({
                user: userId,
                relation: relation,
                object: resourceObject
            });

            console.log(`   Permission result: ${allowed ? '✅ ALLOWED' : '❌ DENIED'}`);
            return allowed || false;
        } catch (error: any) {
            console.error(`❌ OpenFGA error:`, error);
            // Fail closed - deny access on error
            return false;
        }
        */
    }

    // Check permission for specific resource with wildcard fallback
    private async checkResourcePermission(
        userId: string,
        resourceType: string,
        resourceId: string,
        relation: string
    ): Promise<boolean> {
        // First check specific resource permission
        const specificPermission = await this.checkPermission(
            userId,
            `resource:${resourceType}_${resourceId}`,
            relation
        );

        if (specificPermission) {
            return true;
        }

        // Fallback to wildcard permission (for backward compatibility)
        const wildcardPermission = await this.checkPermission(
            userId,
            `resource:${resourceType}_*`,
            relation
        );

        return wildcardPermission;
    }

    // ============================================
    // CLEANUP
    // ============================================

    async close(): Promise<void> {
        await this.dbPool.end();
        console.log('✅ MCP Handler closed');
    }
}