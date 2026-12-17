export type ApiRoute = {
    method: 'get' | 'post' | 'put' | 'patch' | 'delete';
    path: string;
    access: 'open' | 'staff';
    permission: string | null;
};
export type OpenApiDocument = {
    openapi: '3.0.3';
    info: {
        title: string;
        version: string;
        description: string;
    };
    paths: Record<string, Record<string, {
        summary: string;
        description: string;
        security: {
            bearer: string[];
        }[];
    }>>;
    components: {
        securitySchemes: {
            bearer: {
                type: 'http';
                scheme: 'bearer';
            };
        };
    };
};
export declare function routesFromSource(source: string): ApiRoute[];
export declare function routesFromSources(sources: readonly string[]): ApiRoute[];
export declare function openApiDocument(routes: readonly ApiRoute[]): OpenApiDocument;
export declare function apiMarkdown(document: OpenApiDocument): string;
//# sourceMappingURL=openapi.d.ts.map