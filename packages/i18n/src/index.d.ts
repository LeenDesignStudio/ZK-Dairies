declare const en: {
    readonly 'admin.eyebrow': "ZK Premier Dairies";
    readonly 'admin.title': "Operations dashboard";
    readonly 'admin.subtitle': "Staff tools for subscriptions, dispatch and billing.";
    readonly 'admin.openHealth': "API health";
};
export declare const messages: {
    readonly en: {
        readonly 'admin.eyebrow': "ZK Premier Dairies";
        readonly 'admin.title': "Operations dashboard";
        readonly 'admin.subtitle': "Staff tools for subscriptions, dispatch and billing.";
        readonly 'admin.openHealth': "API health";
    };
    readonly ur: Record<"admin.eyebrow" | "admin.title" | "admin.subtitle" | "admin.openHealth", string>;
};
export type Locale = keyof typeof messages;
export type MessageKey = keyof typeof en;
export declare function t(locale: Locale, key: MessageKey): string;
export {};
//# sourceMappingURL=index.d.ts.map