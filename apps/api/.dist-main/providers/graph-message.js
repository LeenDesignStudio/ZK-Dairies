export function toGraphMessage(input) {
    const base = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: input.to.replace(/\D/g, ''),
    };
    switch (input.kind) {
        case 'text':
            return { ...base, type: 'text', text: { preview_url: false, body: input.body } };
        case 'template':
            return {
                ...base,
                type: 'template',
                template: {
                    name: input.name,
                    language: { code: input.language },
                    ...(input.variables.length > 0
                        ? {
                            components: [
                                {
                                    type: 'body',
                                    parameters: input.variables.map((text) => ({ type: 'text', text })),
                                },
                            ],
                        }
                        : {}),
                },
            };
        case 'buttons':
            return {
                ...base,
                type: 'interactive',
                interactive: {
                    type: 'button',
                    body: { text: input.body },
                    action: {
                        buttons: input.buttons.map((button) => ({
                            type: 'reply',
                            reply: { id: button.id, title: button.title },
                        })),
                    },
                },
            };
        case 'list':
            return {
                ...base,
                type: 'interactive',
                interactive: {
                    type: 'list',
                    body: { text: input.body },
                    action: {
                        button: input.button,
                        sections: input.sections.map((section) => ({
                            title: section.title,
                            rows: section.rows.map((row) => ({
                                id: row.id,
                                title: row.title,
                                ...(row.description ? { description: row.description } : {}),
                            })),
                        })),
                    },
                },
            };
        case 'flow':
            return {
                ...base,
                type: 'interactive',
                interactive: {
                    type: 'flow',
                    body: { text: input.body },
                    action: {
                        name: 'flow',
                        parameters: {
                            flow_message_version: '3',
                            flow_id: input.flowId,
                            flow_token: input.flowToken,
                            flow_cta: input.cta,
                        },
                    },
                },
            };
    }
}
//# sourceMappingURL=graph-message.js.map