export interface FieldDoc {
  name: string;
  type: string;
  required?: boolean;
  nullable?: boolean;
  default?: unknown;
  enum?: string[];
  description?: string;
  fields?: FieldDoc[];
  items?: FieldDoc | string;
  example?: unknown;
}

export interface ParamDoc extends FieldDoc {
  in: 'path' | 'query' | 'body';
}

export interface ResponseDoc {
  status: number;
  description: string;
  fields?: FieldDoc[];
  example?: unknown;
}

export interface EndpointDoc {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  description?: string;
  auth: boolean;
  pathParams?: ParamDoc[];
  queryParams?: ParamDoc[];
  body?: { contentType: string; fields: FieldDoc[]; example?: unknown } | null;
  responses: ResponseDoc[];
  errors?: Array<{ status: number; code: string; when: string }>;
}

export interface ApiCatalog {
  name: string;
  version: string;
  baseUrl: string;
  generatedAt: string;
  auth: { type: string; headers: string[]; note: string };
  conventions: {
    contentType: string;
    errorShape: FieldDoc;
    attribution: string;
    rateLimit: string;
  };
  endpoints: EndpointDoc[];
}

function field(
  name: string,
  type: string,
  description: string,
  extra: Partial<FieldDoc> = {},
): FieldDoc {
  return { name, type, description, ...extra };
}

const str = (name: string, description: string, extra: Partial<FieldDoc> = {}): FieldDoc =>
  field(name, 'string', description, extra);
const num = (name: string, description: string, extra: Partial<FieldDoc> = {}): FieldDoc =>
  field(name, 'number', description, extra);
const bool = (name: string, description: string, extra: Partial<FieldDoc> = {}): FieldDoc =>
  field(name, 'boolean', description, extra);

function obj(
  name: string,
  description: string,
  fields: FieldDoc[],
  extra: Partial<FieldDoc> = {},
): FieldDoc {
  return { name, type: 'object', description, fields, ...extra };
}

function arr(
  name: string,
  description: string,
  items: FieldDoc | string,
  extra: Partial<FieldDoc> = {},
): FieldDoc {
  return { name, type: 'array', description, items, ...extra };
}

function pathParam(
  name: string,
  type: string,
  description: string,
  extra: Partial<ParamDoc> = {},
): ParamDoc {
  return { name, type, description, in: 'path', ...extra };
}

function queryParam(
  name: string,
  type: string,
  description: string,
  extra: Partial<ParamDoc> = {},
): ParamDoc {
  return { name, type, description, in: 'query', ...extra };
}

function bodyDoc(fields: FieldDoc[], example?: unknown): NonNullable<EndpointDoc['body']> {
  const doc: NonNullable<EndpointDoc['body']> = { contentType: 'application/json', fields };
  if (example !== undefined) doc.example = example;
  return doc;
}

function response(
  status: number,
  description: string,
  fields?: FieldDoc[],
  example?: unknown,
): ResponseDoc {
  const doc: ResponseDoc = { status, description };
  if (fields) doc.fields = fields;
  if (example !== undefined) doc.example = example;
  return doc;
}

function error(
  status: number,
  code: string,
  when: string,
): { status: number; code: string; when: string } {
  return { status, code, when };
}

const ALERT_TYPES = [
  'mint_authority_change',
  'freeze_authority_change',
  'holder_share_above',
  'liquidity_below_usd',
  'liquidity_drop_pct',
  'price_above',
  'price_below',
];

const authErrors = [
  error(401, 'missing_api_key', 'No Authorization: Bearer <apiKey> or x-api-key header'),
  error(401, 'invalid_api_key', 'The API key is unknown or was rotated'),
];
const validationError = error(
  400,
  'validation_error',
  'Body or query fails schema validation; details contains Zod issues',
);

const biggestMoveFields: FieldDoc[] = [
  str('symbol', 'Token symbol', { example: 'SOL' }),
  str('address', 'Token mint address'),
  num('change24hPct', '24h price change percent', { example: -0.79 }),
  num('change24hUsd', '24h value change in USD', { example: -974.9 }),
  num('valueUsd', 'Current holding value in USD', { example: 122426.43 }),
  str('walletAddress', 'Wallet that produced the move (overall widget move only)', {
    required: false,
  }),
];

const walletTokenFields: FieldDoc[] = [
  str('address', 'Token mint address'),
  str('symbol', 'Token symbol'),
  str('name', 'Token name', { required: false }),
  num('balance', 'Token balance'),
  num('priceUsd', 'Price in USD'),
  num('valueUsd', 'Value in USD'),
  num('h24Pct', '24h price change percent'),
  num('sharePct', 'Share of the wallet value'),
];

const walletTradeFields: FieldDoc[] = [
  str('txHash', 'Transaction hash'),
  str('kind', 'Trade kind', { example: 'buy' }),
  num('volumeUsd', 'Trade volume in USD'),
  str('timestamp', 'Block timestamp'),
  str('fromToken', 'From token address', { required: false }),
  str('toToken', 'To token address', { required: false }),
  bool('anomalous', 'CoinGecko anomaly flag', { required: false }),
];

const walletSnapshotFields: FieldDoc[] = [
  str('walletId', 'Tracked wallet id'),
  str('userId', 'Owner user id'),
  str('network', 'Network'),
  str('address', 'Wallet address'),
  num('totalValueUsd', 'Total value in USD'),
  num('change24hUsd', '24h change in USD'),
  num('change24hPct', '24h change percent'),
  num('holdingsCount', 'Number of priced holdings'),
  num('realizedPnlUsd', 'Realized PnL in USD'),
  num('unrealizedPnlUsd', 'Unrealized PnL in USD'),
  arr('tokens', 'Priced holdings, largest first', obj('token', 'Holding', walletTokenFields)),
  arr(
    'recentTrades',
    'Up to 50 recent trades',
    obj('trade', 'Recent trade', walletTradeFields),
  ),
  str('at', 'Snapshot timestamp'),
];

const walletSummaryFields: FieldDoc[] = [
  str('id', 'Tracked wallet id'),
  str('address', 'Solana address'),
  str('network', 'Network', { example: 'solana' }),
  str('label', 'User label', { nullable: true }),
  str('deviceToken', 'Device this wallet is attached to', { nullable: true }),
  num('totalValueUsd', 'Total value in USD', { nullable: true }),
  num('change24hPct', '24h change percent', { nullable: true }),
  num('change24hUsd', '24h change in USD', { nullable: true }),
  num('holdingsCount', 'Number of priced holdings', { required: false }),
  num('realizedPnlUsd', 'Realized PnL in USD', { required: false }),
  num('unrealizedPnlUsd', 'Unrealized PnL in USD', { required: false }),
  obj('biggestMove', 'Largest 24h move, or null', biggestMoveFields, { nullable: true }),
  str('lastRefreshedAt', 'Last refresh timestamp', { nullable: true }),
];

const walletCreateFields: FieldDoc[] = [
  str('id', 'Tracked wallet id'),
  str('address', 'Solana address'),
  str('network', 'Network'),
  str('label', 'User label', { nullable: true }),
  str('deviceToken', 'Attached device token', { nullable: true }),
  str('createdAt', 'Created timestamp'),
];

const trackedWalletFields: FieldDoc[] = [
  str('id', 'Tracked wallet id'),
  str('userId', 'Owner user id'),
  str('deviceToken', 'Attached device token', { required: false }),
  str('network', 'Network'),
  str('address', 'Solana address'),
  str('label', 'User label', { required: false }),
  str('createdAt', 'Created timestamp'),
  str('lastRefreshedAt', 'Last refresh timestamp', { required: false }),
  str('lastActivityAlertAt', 'Last activity alert timestamp', { required: false }),
];

const alertFields: FieldDoc[] = [
  str('id', 'Alert id'),
  str('userId', 'Owner user id'),
  str('network', 'Network'),
  str('address', 'Token address'),
  str('symbol', 'Token symbol', { required: false }),
  str('name', 'Token name', { required: false }),
  str('type', 'Alert type', { enum: ALERT_TYPES }),
  num('threshold', 'Threshold (percent or USD depending on type)', { required: false }),
  str('deviceToken', 'Device that receives the push'),
  bool('enabled', 'Whether the alert is active'),
  str('createdAt', 'Created timestamp'),
  str('updatedAt', 'Updated timestamp'),
  str('lastTriggeredAt', 'Last trigger timestamp', { required: false }),
];

const watchlistItemFields: FieldDoc[] = [
  str('id', 'Watchlist item id'),
  str('userId', 'Owner user id'),
  str('network', 'Network'),
  str('address', 'Token address'),
  str('symbol', 'Token symbol', { required: false }),
  str('name', 'Token name', { required: false }),
  str('note', 'User note', { required: false }),
  str('createdAt', 'Created timestamp'),
];

const userFields: FieldDoc[] = [
  str('id', 'User id'),
  str('walletAddress', 'Primary wallet address', { nullable: true }),
  str('label', 'User label', { nullable: true }),
  str('createdAt', 'Created timestamp'),
  str('lastSeenAt', 'Last seen timestamp'),
];

const countsFields: FieldDoc[] = [
  num('watchlist', 'Watchlist items'),
  num('alerts', 'Alert rules'),
  num('devices', 'Registered devices'),
];

const deviceFields: FieldDoc[] = [
  str('token', 'FCM device token'),
  str('platform', 'Platform', { nullable: true, enum: ['android', 'ios', 'web', 'unknown'] }),
  str('createdAt', 'Created timestamp'),
  str('lastSeenAt', 'Last seen timestamp'),
];

const securityFields: FieldDoc[] = [
  str('network', 'Network'),
  str('address', 'Token address'),
  str('name', 'Token name'),
  str('symbol', 'Token symbol'),
  str('image', 'Token image URL', { nullable: true }),
  num('gtScore', 'CoinGecko GT score'),
  bool('gtVerified', 'Whether GT verified'),
  bool('mintAuthority', 'Mint authority active'),
  bool('freezeAuthority', 'Freeze authority active'),
  num('top10Pct', 'Top-10 holder share percent'),
  num('holdersCount', 'Holder count'),
  num('liquidityUsd', 'Total pool liquidity in USD'),
  num('developerHoldingPct', 'Developer holding percent'),
  obj(
    'deepestPool',
    'Deepest pool by USD reserve',
    [
      str('address', 'Pool address'),
      str('name', 'Pool name'),
      num('reserveUsd', 'Reserve in USD'),
    ],
    { nullable: true },
  ),
  arr('flags', 'Risk flags', 'string'),
  num('score', 'App-computed safety score 0-100'),
  str('verdict', 'App-computed verdict', { enum: ['safe', 'caution', 'danger'] }),
  str('oneLine', 'One-line summary'),
  str('disclaimer', 'Score disclaimer'),
  str('asOf', 'Data timestamp'),
  str('attribution', 'Data attribution'),
  arr(
    'sources',
    'CoinGecko endpoints used',
    obj('source', 'Source', [
      str('endpoint', 'CoinGecko endpoint path'),
      str('fetchedAt', 'Fetch timestamp'),
    ]),
  ),
];

const exitQuoteFields: FieldDoc[] = [
  str('network', 'Network'),
  str('address', 'Token address'),
  str('symbol', 'Token symbol', { nullable: true }),
  str('name', 'Token name', { nullable: true }),
  obj(
    'pool',
    'Deepest usable pool',
    [
      str('address', 'Pool address'),
      str('name', 'Pool name'),
      num('reserveUsd', 'Reserve in USD'),
    ],
    { nullable: true },
  ),
  num('priceUsd', 'Pool price in USD'),
  num('amountTokens', 'Amount of tokens sold'),
  num('grossUsd', 'Gross USD before impact'),
  num('priceImpactPct', 'Estimated price impact percent'),
  num('avgPriceUsd', 'Average execution price'),
  num('netUsd', 'Estimated net USD after impact'),
  arr('warnings', 'Risk warnings', 'string'),
  bool('estimate', 'Always true; this is an estimate'),
  str('disclaimer', 'Estimate disclaimer'),
  str('asOf', 'Data timestamp'),
  str('attribution', 'Data attribution'),
  arr(
    'sources',
    'CoinGecko endpoints used',
    obj('source', 'Source', [
      str('endpoint', 'CoinGecko endpoint path'),
      str('fetchedAt', 'Fetch timestamp'),
    ]),
  ),
];

const widgetWalletFields: FieldDoc[] = [
  str('address', 'Wallet address'),
  str('label', 'User label', { nullable: true }),
  num('totalValueUsd', 'Wallet value in USD'),
  num('change24hUsd', '24h change in USD'),
  num('change24hPct', '24h change percent'),
  obj('biggestMove', 'Largest 24h move in this wallet', biggestMoveFields, { nullable: true }),
  str('lastUpdatedAt', 'Snapshot timestamp'),
];

const ENDPOINTS: EndpointDoc[] = [
  {
    method: 'GET',
    path: '/health',
    summary: 'Liveness and runtime snapshot',
    description:
      'Returns uptime, cache stats, stored entity counts, whether the CoinGecko key is configured, and the push mode.',
    auth: false,
    responses: [
      response(
        200,
        'Service is up',
        [
          bool('ok', 'Always true when the process is serving'),
          num('uptimeSec', 'Process uptime in seconds'),
          obj('cache', 'In-process cache stats', [
            num('entries', 'Cached entries'),
            num('live', 'Entries not expired'),
            num('hits', 'Cache hits'),
            num('misses', 'Cache misses'),
          ]),
          obj('counts', 'Stored entity counts', [
            num('users', 'Users'),
            num('devices', 'Devices'),
            num('watchlist', 'Watchlist items'),
            num('alerts', 'Alert rules'),
            num('wallets', 'Tracked wallets'),
          ]),
          bool('coingeckoKeyConfigured', 'True when COINGECKO_API_KEY is loaded'),
          str('push', 'Push mode', { enum: ['dry-run', 'fcm'] }),
        ],
        {
          ok: true,
          uptimeSec: 42,
          cache: { entries: 0, live: 0, hits: 0, misses: 0 },
          counts: { users: 0, devices: 0, watchlist: 0, alerts: 0, wallets: 0 },
          coingeckoKeyConfigured: true,
          push: 'dry-run',
        },
      ),
    ],
  },
  {
    method: 'GET',
    path: '/endpoints',
    summary: 'This API catalog',
    description:
      'Returns every endpoint with auth requirements, path/query/body parameters, response fields, and examples.',
    auth: false,
    responses: [
      response(200, 'API catalog', [
        str('name', 'API name'),
        str('version', 'API version'),
        str('baseUrl', 'Base URL derived from the request'),
        str('generatedAt', 'Catalog generation timestamp'),
        obj('auth', 'Authentication scheme', [
          str('type', 'Auth type', { example: 'apiKey' }),
          arr('headers', 'Accepted headers', 'string'),
          str('note', 'How to get and use the key'),
        ]),
        obj('conventions', 'Shared conventions', [
          str('contentType', 'Request/response content type'),
          obj('errorShape', 'Error envelope', [
            str('code', 'Machine-readable error code'),
            str('message', 'Human-readable message'),
            arr('details', 'Zod issues when code=validation_error', 'object', {
              required: false,
            }),
          ]),
          str('attribution', 'Data attribution'),
          str('rateLimit', 'Rate limit description'),
        ]),
        arr(
          'endpoints',
          'Every endpoint document',
          obj('endpoint', 'Endpoint document', [
            str('method', 'HTTP method', { enum: ['GET', 'POST', 'PATCH', 'DELETE'] }),
            str('path', 'Path template'),
            str('summary', 'Short summary'),
            str('description', 'Longer description', { required: false }),
            bool('auth', 'Whether an API key is required'),
            arr('pathParams', 'Path parameters', 'ParamDoc'),
            arr('queryParams', 'Query parameters', 'ParamDoc'),
            obj(
              'body',
              'JSON request body',
              [
                str('contentType', 'Content type'),
                arr('fields', 'Body fields', 'FieldDoc'),
                obj('example', 'Example body', []),
              ],
              { nullable: true },
            ),
            arr(
              'responses',
              'Responses',
              obj('response', 'Response', [
                num('status', 'HTTP status'),
                str('description', 'Description'),
                arr('fields', 'Top-level response fields', 'FieldDoc'),
                obj('example', 'Example response', []),
              ]),
            ),
            arr(
              'errors',
              'Error responses',
              obj('error', 'Error', [
                num('status', 'HTTP status'),
                str('code', 'Error code'),
                str('when', 'When it happens'),
              ]),
            ),
          ]),
        ),
      ]),
    ],
  },
  {
    method: 'GET',
    path: '/token/:address/security',
    summary: 'Token safety score and risk flags',
    description:
      'Fetches CoinGecko token info and pools, then computes an explainable 0-100 score and verdict.',
    auth: false,
    pathParams: [
      pathParam('address', 'string', 'Solana token mint address', {
        example: 'NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump',
      }),
    ],
    queryParams: [queryParam('network', 'string', 'Network', { default: 'solana' })],
    responses: [
      response(200, 'Security snapshot', securityFields, {
        network: 'solana',
        address: 'NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump',
        name: 'Punch',
        symbol: 'Punch',
        score: 100,
        verdict: 'safe',
        top10Pct: 19.07,
        liquidityUsd: 455470.16,
        flags: [],
        asOf: '2026-12-14T13:33:46.648Z',
        attribution: 'Data by CoinGecko API',
      }),
    ],
    errors: [
      validationError,
      error(400, 'invalid_address', 'Address fails format check'),
      error(404, 'not_found', 'Token info not found'),
    ],
  },
  {
    method: 'GET',
    path: '/token/:address/exit-quote',
    summary: 'Estimate the USD you would get for selling a token amount',
    description:
      'Uses the deepest pool and a constant-product approximation. This is an estimate, not a binding quote.',
    auth: false,
    pathParams: [pathParam('address', 'string', 'Solana token mint address')],
    queryParams: [
      queryParam('network', 'string', 'Network', { default: 'solana' }),
      queryParam('amount', 'number', 'Amount of tokens to sell (token units)', {
        required: false,
      }),
      queryParam('amountUsd', 'number', 'USD value to sell; converted to tokens', {
        required: false,
      }),
    ],
    responses: [
      response(200, 'Exit estimate', exitQuoteFields, {
        network: 'solana',
        address: 'NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump',
        symbol: 'Punch',
        priceUsd: 0.0012,
        amountTokens: 1000000,
        grossUsd: 1200,
        priceImpactPct: 1.2,
        netUsd: 1185.6,
        warnings: [],
        estimate: true,
        asOf: '2026-12-14T13:33:46.648Z',
        attribution: 'Data by CoinGecko API',
      }),
    ],
    errors: [
      validationError,
      error(400, 'invalid_address', 'Address fails format check'),
      error(400, 'missing_amount', 'Neither amount nor amountUsd was provided'),
      error(400, 'invalid_amount', 'Amount is not positive'),
      error(422, 'no_liquidity', 'No pool with liquidity and price'),
      error(422, 'no_price', 'Pool price unavailable'),
    ],
  },
  {
    method: 'POST',
    path: '/users',
    summary: 'Register a user and get an API key',
    description: 'The API key is returned exactly once. Store it securely.',
    auth: false,
    body: bodyDoc(
      [
        str('walletAddress', 'Optional primary Solana wallet', { required: false }),
        str('label', 'Optional display label', { required: false, example: 'Victor' }),
      ],
      { label: 'Victor' },
    ),
    responses: [
      response(
        201,
        'User created; apiKey shown once',
        [
          str('userId', 'User id'),
          str('apiKey', 'API key; shown only once'),
          str('walletAddress', 'Primary wallet or null', { nullable: true }),
          str('label', 'Label or null', { nullable: true }),
          str('createdAt', 'Created timestamp'),
          str('warning', 'Reminder to store the key'),
        ],
        {
          userId: 'f1b27145-605d-5003-b2b4-0414bc476b0f',
          apiKey: 'tb_...',
          walletAddress: null,
          label: 'Victor',
          createdAt: '2026-12-14T13:33:46.648Z',
          warning: 'Store this API key now; it is shown only once.',
        },
      ),
    ],
    errors: [
      validationError,
      error(400, 'invalid_address', 'walletAddress fails format check'),
    ],
  },
  {
    method: 'GET',
    path: '/users/me',
    summary: 'Current user profile and counts',
    auth: true,
    responses: [
      response(
        200,
        'Current user',
        [
          obj('user', 'User profile', userFields),
          obj('counts', 'Owned resource counts', countsFields),
        ],
        {
          user: {
            id: 'f1b27145-605d-5003-b2b4-0414bc476b0f',
            walletAddress: null,
            label: 'Victor',
            createdAt: '2026-12-14T13:33:46.648Z',
            lastSeenAt: '2026-12-14T13:33:46.648Z',
          },
          counts: { watchlist: 0, alerts: 0, devices: 0 },
        },
      ),
    ],
    errors: authErrors,
  },
  {
    method: 'POST',
    path: '/users/rotate-key',
    summary: 'Rotate the API key',
    description: 'Returns a new API key and invalidates the old one. Shown once.',
    auth: true,
    responses: [
      response(
        200,
        'New API key',
        [
          str('apiKey', 'New API key; shown only once'),
          str('warning', 'Reminder to store the key'),
        ],
        {
          apiKey: 'tb_...',
          warning: 'Store this API key now; it is shown only once.',
        },
      ),
    ],
    errors: authErrors,
  },
  {
    method: 'GET',
    path: '/watchlist',
    summary: 'List watchlist with optional enrichment',
    auth: true,
    queryParams: [
      queryParam('enrich', 'string', 'Enrichment level', {
        enum: ['none', 'price', 'security'],
        default: 'price',
      }),
    ],
    responses: [
      response(
        200,
        'Watchlist',
        [
          arr(
            'items',
            'Enriched watchlist items',
            obj('item', 'Watchlist item', [
              ...watchlistItemFields,
              num('priceUsd', 'Current price in USD', { nullable: true }),
              num('alerts', 'Number of alert rules for this token'),
              obj(
                'security',
                'Security summary when enrich=security',
                [
                  num('score', 'Safety score'),
                  str('verdict', 'Verdict'),
                  str('oneLine', 'One-line summary'),
                  arr('flags', 'Risk flags', 'string'),
                ],
                { nullable: true, required: false },
              ),
            ]),
          ),
        ],
        {
          items: [
            {
              id: '...',
              network: 'solana',
              address: '...',
              symbol: 'Punch',
              priceUsd: 0.0012,
              alerts: 1,
            },
          ],
        },
      ),
    ],
    errors: authErrors,
  },
  {
    method: 'POST',
    path: '/watchlist',
    summary: 'Watch a token and optionally create alerts in one call',
    description:
      'Auto-fills symbol/name from CoinGecko, auto-resolves the device, and can create up to 20 alert rules.',
    auth: true,
    body: bodyDoc(
      [
        str('network', 'Network', { default: 'solana' }),
        str('address', 'Token mint address'),
        str('symbol', 'Token symbol; auto-filled if omitted', { required: false }),
        str('name', 'Token name; auto-filled if omitted', { required: false }),
        str('note', 'User note', { required: false }),
        str('deviceToken', 'Device token; defaults to the latest registered device', {
          required: false,
        }),
        arr(
          'alerts',
          'Alert rules to create',
          obj('rule', 'Alert rule', [
            str('type', 'Alert type', { enum: ALERT_TYPES }),
            num('threshold', 'Threshold; required for numeric types', { required: false }),
            str('symbol', 'Override symbol', { required: false }),
            str('name', 'Override name', { required: false }),
          ]),
          { required: false },
        ),
      ],
      {
        address: 'NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump',
        note: 'Watching',
        alerts: [{ type: 'price_above', threshold: 0.01 }],
      },
    ),
    responses: [
      response(
        201,
        'Watchlist item and created alerts',
        [
          obj('item', 'Created watchlist item', watchlistItemFields),
          arr('alerts', 'Created alert rules', obj('alert', 'Alert', alertFields)),
        ],
        {
          item: { id: '...', address: '...', symbol: 'Punch' },
          alerts: [{ id: '...', type: 'price_above', threshold: 0.01 }],
        },
      ),
    ],
    errors: [
      ...authErrors,
      validationError,
      error(400, 'invalid_address', 'Address fails format check'),
      error(400, 'no_device', 'Alerts requested but no deviceToken and no registered device'),
      error(409, 'device_in_use', 'deviceToken belongs to another user'),
    ],
  },
  {
    method: 'PATCH',
    path: '/watchlist/:id',
    summary: 'Update a watchlist item',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Watchlist item id')],
    body: bodyDoc(
      [
        str('note', 'New note', { required: false }),
        str('symbol', 'New symbol', { required: false }),
        str('name', 'New name', { required: false }),
      ],
      { note: 'Updated note' },
    ),
    responses: [
      response(200, 'Updated item', watchlistItemFields, {
        id: '...',
        note: 'Updated note',
      }),
    ],
    errors: [
      ...authErrors,
      validationError,
      error(404, 'not_found', 'Watchlist item not found'),
    ],
  },
  {
    method: 'DELETE',
    path: '/watchlist/:id',
    summary: 'Remove a watchlist item',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Watchlist item id')],
    responses: [response(204, 'Deleted')],
    errors: [...authErrors, error(404, 'not_found', 'Watchlist item not found')],
  },
  {
    method: 'GET',
    path: '/alerts',
    summary: 'List alert rules',
    auth: true,
    queryParams: [
      queryParam('network', 'string', 'Filter by network', { required: false }),
      queryParam('address', 'string', 'Filter by token address', { required: false }),
    ],
    responses: [
      response(200, 'Alerts', [arr('alerts', 'Alert rules', obj('alert', 'Alert', alertFields))], {
        alerts: [],
      }),
    ],
    errors: [...authErrors, validationError],
  },
  {
    method: 'POST',
    path: '/alerts',
    summary: 'Create an alert rule',
    description:
      'Auto-resolves the device, auto-registers an unknown token, fills symbol/name, and optionally adds the token to the watchlist.',
    auth: true,
    body: bodyDoc(
      [
        str('network', 'Network', { default: 'solana' }),
        str('address', 'Token mint address'),
        str('deviceToken', 'Device token; defaults to the latest registered device', {
          required: false,
        }),
        bool('addToWatchlist', 'Also add the token to the watchlist', { default: true }),
        str('type', 'Alert type', { enum: ALERT_TYPES }),
        num('threshold', 'Threshold; required for numeric types', { required: false }),
        str('symbol', 'Override symbol', { required: false }),
        str('name', 'Override name', { required: false }),
      ],
      {
        address: 'NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump',
        type: 'price_above',
        threshold: 0.01,
      },
    ),
    responses: [
      response(201, 'Created alert', alertFields, {
        id: '...',
        type: 'price_above',
        threshold: 0.01,
        enabled: true,
      }),
    ],
    errors: [
      ...authErrors,
      validationError,
      error(400, 'invalid_address', 'Address fails format check'),
      error(400, 'no_device', 'No deviceToken and no registered device'),
      error(409, 'device_in_use', 'deviceToken belongs to another user'),
    ],
  },
  {
    method: 'DELETE',
    path: '/alerts/:id',
    summary: 'Delete an alert rule',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Alert id')],
    responses: [response(204, 'Deleted')],
    errors: [...authErrors, error(404, 'not_found', 'Alert not found')],
  },
  {
    method: 'GET',
    path: '/devices',
    summary: 'List registered devices',
    description: 'Device tokens are masked in the response.',
    auth: true,
    responses: [
      response(
        200,
        'Devices',
        [
          num('count', 'Number of devices'),
          arr('devices', 'Devices with masked tokens', obj('device', 'Device', deviceFields)),
        ],
        {
          count: 1,
          devices: [
            {
              token: 'abc…1234',
              platform: 'android',
              createdAt: '2026-12-14T13:33:46.648Z',
              lastSeenAt: '2026-12-14T13:33:46.648Z',
            },
          ],
        },
      ),
    ],
    errors: authErrors,
  },
  {
    method: 'POST',
    path: '/devices',
    summary: 'Register or refresh a device token',
    auth: true,
    body: bodyDoc(
      [
        str('token', 'FCM device token', { example: 'fcm-token-...' }),
        str('platform', 'Platform', {
          required: false,
          enum: ['android', 'ios', 'web', 'unknown'],
        }),
      ],
      { token: 'fcm-token-...', platform: 'android' },
    ),
    responses: [
      response(
        201,
        'Device registered',
        [bool('ok', 'Always true'), obj('device', 'Registered device', deviceFields)],
        {
          ok: true,
          device: {
            token: 'fcm-token-...',
            platform: 'android',
            createdAt: '2026-12-14T13:33:46.648Z',
            lastSeenAt: '2026-12-14T13:33:46.648Z',
          },
        },
      ),
    ],
    errors: [
      ...authErrors,
      validationError,
      error(409, 'device_in_use', 'deviceToken belongs to another user'),
    ],
  },
  {
    method: 'DELETE',
    path: '/devices/:token',
    summary: 'Remove a device',
    auth: true,
    pathParams: [pathParam('token', 'string', 'FCM device token')],
    responses: [response(204, 'Deleted')],
    errors: [...authErrors, error(404, 'not_found', 'Device not found')],
  },
  {
    method: 'POST',
    path: '/wallets',
    summary: 'Add a tracked wallet and fetch its first snapshot',
    description:
      'Validates the address, saves it to the user, and immediately fetches balances, PnL, and recent trades.',
    auth: true,
    body: bodyDoc(
      [
        str('network', 'Network', { default: 'solana' }),
        str('address', 'Solana wallet address'),
        str('label', 'User label', { required: false }),
        str('deviceToken', 'Attach the wallet to a device', { required: false }),
      ],
      {
        address: 'zmpMLRAH2Nt5ZDaax1jXH9QdmVRzw7rHm84sKpZa6wy',
        label: 'main',
      },
    ),
    responses: [
      response(
        201,
        'Wallet added and first snapshot fetched',
        [
          obj('wallet', 'Tracked wallet', walletCreateFields),
          obj('summary', 'Wallet summary', walletSummaryFields),
        ],
        {
          wallet: {
            id: '...',
            address: 'zmpMLRAH2Nt5ZDaax1jXH9QdmVRzw7rHm84sKpZa6wy',
            network: 'solana',
            label: 'main',
            deviceToken: null,
            createdAt: '2026-12-14T13:33:46.648Z',
          },
          summary: {
            totalValueUsd: 2644.83,
            change24hPct: -0.77,
            holdingsCount: 13,
            biggestMove: { symbol: 'SOL', change24hPct: -0.79, change24hUsd: -18.25 },
          },
        },
      ),
    ],
    errors: [
      ...authErrors,
      validationError,
      error(400, 'invalid_address', 'Address fails format check'),
      error(409, 'device_in_use', 'deviceToken belongs to another user'),
    ],
  },
  {
    method: 'GET',
    path: '/wallets',
    summary: 'List tracked wallets',
    auth: true,
    queryParams: [
      queryParam('deviceToken', 'string', 'Only wallets attached to this device', {
        required: false,
      }),
    ],
    responses: [
      response(
        200,
        'Tracked wallets',
        [arr('wallets', 'Wallet summaries', obj('wallet', 'Wallet summary', walletSummaryFields))],
        {
          wallets: [
            {
              id: '...',
              address: 'zmpMLRAH2Nt5ZDaax1jXH9QdmVRzw7rHm84sKpZa6wy',
              label: 'main',
              totalValueUsd: 2644.83,
              change24hPct: -0.77,
            },
          ],
        },
      ),
    ],
    errors: authErrors,
  },
  {
    method: 'GET',
    path: '/wallets/:id',
    summary: 'Get a wallet and its latest snapshot',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Tracked wallet id')],
    responses: [
      response(200, 'Wallet and snapshot', [
        obj('wallet', 'Tracked wallet', trackedWalletFields),
        obj('snapshot', 'Latest snapshot, or null if never refreshed', walletSnapshotFields, {
          nullable: true,
        }),
      ]),
    ],
    errors: [...authErrors, error(404, 'not_found', 'Wallet not found')],
  },
  {
    method: 'PATCH',
    path: '/wallets/:id',
    summary: 'Update a tracked wallet',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Tracked wallet id')],
    body: bodyDoc(
      [
        str('label', 'New label', { required: false }),
        str('deviceToken', 'New device token', { required: false }),
      ],
      { label: 'renamed' },
    ),
    responses: [response(200, 'Updated wallet', trackedWalletFields)],
    errors: [
      ...authErrors,
      validationError,
      error(404, 'not_found', 'Wallet not found'),
      error(409, 'device_in_use', 'deviceToken belongs to another user'),
    ],
  },
  {
    method: 'DELETE',
    path: '/wallets/:id',
    summary: 'Stop tracking a wallet',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Tracked wallet id')],
    responses: [response(204, 'Deleted')],
    errors: [...authErrors, error(404, 'not_found', 'Wallet not found')],
  },
  {
    method: 'POST',
    path: '/wallets/:id/refresh',
    summary: 'Force a wallet refresh now',
    auth: true,
    pathParams: [pathParam('id', 'string', 'Tracked wallet id')],
    responses: [
      response(200, 'Fresh summary and snapshot', [
        obj('summary', 'Wallet summary', walletSummaryFields),
        obj('snapshot', 'Fresh snapshot', walletSnapshotFields),
      ]),
    ],
    errors: [...authErrors, error(404, 'not_found', 'Wallet not found')],
  },
  {
    method: 'GET',
    path: '/widget',
    summary: 'Aggregate widget payload for a device',
    description:
      'Reads persisted snapshots and refreshes stale ones. Returns total value, 24h change, biggest move, and per-wallet rows.',
    auth: true,
    queryParams: [
      queryParam('deviceToken', 'string', 'Limit to wallets attached to this device', {
        required: false,
      }),
    ],
    responses: [
      response(
        200,
        'Widget aggregate',
        [
          num('totalValueUsd', 'Total value across wallets'),
          num('change24hUsd', '24h change in USD'),
          num('change24hPct', '24h change percent'),
          obj(
            'biggestMove',
            'Largest 24h move across all wallets; includes walletAddress',
            biggestMoveFields,
            { nullable: true },
          ),
          arr('wallets', 'Per-wallet rows', obj('wallet', 'Wallet row', widgetWalletFields)),
          num('walletCount', 'Number of wallets included'),
          str('asOf', 'Response timestamp'),
          str('attribution', 'Data attribution'),
        ],
        {
          totalValueUsd: 2644.83,
          change24hUsd: -20.51,
          change24hPct: -0.77,
          biggestMove: {
            symbol: 'SOL',
            change24hPct: -0.79,
            change24hUsd: -18.25,
            valueUsd: 2292.41,
            walletAddress: 'zmpMLRAH2Nt5ZDaax1jXH9QdmVRzw7rHm84sKpZa6wy',
          },
          wallets: [
            {
              address: 'zmpMLRAH2Nt5ZDaax1jXH9QdmVRzw7rHm84sKpZa6wy',
              label: 'main',
              totalValueUsd: 2644.83,
              change24hUsd: -20.51,
              change24hPct: -0.77,
              biggestMove: { symbol: 'SOL', change24hPct: -0.79, change24hUsd: -18.25 },
              lastUpdatedAt: '2026-12-14T13:33:46.648Z',
            },
          ],
          walletCount: 1,
          asOf: '2026-12-14T13:33:46.648Z',
          attribution: 'Data by CoinGecko API',
        },
      ),
    ],
    errors: [...authErrors, error(404, 'not_found', 'Device not found')],
  },
];

export function buildApiCatalog(baseUrl: string): ApiCatalog {
  return {
    name: 'Tail Brief API',
    version: '0.1.0',
    baseUrl,
    generatedAt: new Date().toISOString(),
    auth: {
      type: 'apiKey',
      headers: ['Authorization: Bearer <apiKey>', 'x-api-key: <apiKey>'],
      note: 'POST /users returns the API key once. Use it on every user-scoped endpoint.',
    },
    conventions: {
      contentType: 'application/json',
      errorShape: obj('error', 'Error envelope', [
        str('code', 'Machine-readable error code'),
        str('message', 'Human-readable message'),
        arr('details', 'Zod issues when code=validation_error', 'object', { required: false }),
      ]),
      attribution: 'Data by CoinGecko API',
      rateLimit: '120 requests/min per IP (RATE_LIMIT_PER_MIN); 429 when exceeded',
    },
    endpoints: ENDPOINTS,
  };
}
