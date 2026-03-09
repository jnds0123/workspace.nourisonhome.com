export const queryKeys = {
  tickets: {
    all: ['tickets'],
    list: (params) => ['tickets', 'list', params],
    detail: (id) => ['tickets', 'detail', id],
    messages: (id) => ['tickets', 'messages', id],
    audit: (id) => ['tickets', 'audit', id],
  },
  agents: {
    all: ['agents'],
    list: () => ['agents', 'list'],
    online: () => ['agents', 'online'],
    detail: (id) => ['agents', 'detail', id],
  },
  stats: {
    dashboard: () => ['stats', 'dashboard'],
  },
  admin: {
    departments: () => ['admin', 'departments'],
    statuses: () => ['admin', 'statuses'],
    urgency: () => ['admin', 'urgency'],
    labels: () => ['admin', 'labels'],
    fields: () => ['admin', 'fields'],
  },
  queues: {
    all: ['queues'],
    list: () => ['queues', 'list'],
    tickets: (id) => ['queues', 'tickets', id],
  },
  macros: {
    all: ['macros'],
    list: () => ['macros', 'list'],
    detail: (id) => ['macros', 'detail', id],
  },
  snippets: {
    all: ['snippets'],
    list: (params) => ['snippets', 'list', params],
  },
  slas: {
    all: ['slas'],
    list: () => ['slas', 'list'],
    ticket: (id) => ['slas', 'ticket', id],
  },
  automations: {
    all: ['automations'],
    list: () => ['automations', 'list'],
    detail: (id) => ['automations', 'detail', id],
  },
  tasks: {
    all: ['tasks'],
    list: (params) => ['tasks', 'list', params],
  },
  kb: {
    all: ['kb'],
    categories: () => ['kb', 'categories'],
    articles: (params) => ['kb', 'articles', params],
    article: (id) => ['kb', 'article', id],
  },
  geoip: {
    all: ['geoip'],
    countries: () => ['geoip', 'countries'],
  },
  escalations: {
    all: ['escalations'],
    list: () => ['escalations', 'list'],
  },
};
