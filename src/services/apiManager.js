/**
 * Multi-API Manager - Intelligent API orchestration system
 * Manages multiple financial data APIs to maximize efficiency and data availability
 */

// API Configuration
const API_CONFIG = {
    FMP: {
        name: 'Financial Modeling Prep',
        key: 'Kz51D2WEn3beZFzMOCXezvens9jmz5DY',
        baseUrl: 'https://financialmodelingprep.com/stable',
        rateLimit: {
            requestsPerDay: 250,
            requestsPerMinute: 10
        },
        capabilities: ['fundamentals', 'profile', 'quote', 'search', 'incomeStatement', 'balanceSheet', 'cashFlow', 'keyMetrics', 'ratios'],
        priority: {
            fundamentals: 1,
            profile: 1,
            incomeStatement: 1,
            balanceSheet: 1,
            cashFlow: 1,
            keyMetrics: 1,
            ratios: 1,
            search: 1
        }
    },
    FINNHUB: {
        name: 'Finnhub',
        key: 'd599pq9r01qnj71in1r0d599pq9r01qnj71in1rg',
        baseUrl: 'https://finnhub.io/api/v1',
        rateLimit: {
            requestsPerMinute: 60
        },
        capabilities: ['profile', 'quote', 'news', 'recommendation', 'priceTarget', 'earnings', 'peers', 'basicFinancials', 'insiderTransactions', 'esg'],
        priority: {
            quote: 1,          // Real-time quote - Finnhub is best
            news: 1,           // Company news
            recommendation: 1, // Analyst recommendations
            priceTarget: 1,    // Price targets
            peers: 1,          // Similar companies
            esg: 1,            // ESG scores
            profile: 2,        // Backup for profile
            basicFinancials: 2 // Basic metrics backup
        }
    },
    MARKETSTACK: {
        name: 'Marketstack',
        key: '236625b392bc7c5a83570d9569ed7b52',
        baseUrl: 'https://api.marketstack.com/v1',
        rateLimit: {
            requestsPerMonth: 100,
            requestsPerSecond: 5
        },
        capabilities: ['eod', 'historicalPrices', 'splits', 'dividends', 'indices'],
        priority: {
            historicalPrices: 1, // 30 years of EOD data
            splits: 1,           // Stock splits
            dividends: 1,        // Dividend history
            indices: 1           // Market indices
        }
    }
};

// Usage tracking per API
const usageTracker = {
    FMP: {
        dailyRequests: 0,
        lastReset: new Date().toDateString(),
        minuteRequests: 0,
        lastMinuteReset: Date.now()
    },
    FINNHUB: {
        minuteRequests: 0,
        lastMinuteReset: Date.now()
    },
    MARKETSTACK: {
        monthlyRequests: parseInt(localStorage.getItem('marketstack_monthly') || '0'),
        lastMonthReset: localStorage.getItem('marketstack_month') || new Date().getMonth().toString(),
        secondRequests: 0,
        lastSecondReset: Date.now()
    }
};

// Cache for API responses
const responseCache = new Map();
const CACHE_DURATION = {
    profile: 24 * 60 * 60 * 1000,        // 24 hours
    quote: 1 * 60 * 1000,                 // 1 minute
    fundamentals: 6 * 60 * 60 * 1000,     // 6 hours
    news: 15 * 60 * 1000,                 // 15 minutes
    recommendation: 4 * 60 * 60 * 1000,   // 4 hours
    historicalPrices: 60 * 60 * 1000,     // 1 hour
    splits: 24 * 60 * 60 * 1000,          // 24 hours
    dividends: 24 * 60 * 60 * 1000        // 24 hours
};

/**
 * Check and update rate limits
 */
function checkRateLimit(apiName) {
    const now = Date.now();
    const tracker = usageTracker[apiName];
    const config = API_CONFIG[apiName];

    // Reset counters if needed
    if (apiName === 'FMP') {
        if (tracker.lastReset !== new Date().toDateString()) {
            tracker.dailyRequests = 0;
            tracker.lastReset = new Date().toDateString();
        }
        if (now - tracker.lastMinuteReset > 60000) {
            tracker.minuteRequests = 0;
            tracker.lastMinuteReset = now;
        }
        return tracker.dailyRequests < config.rateLimit.requestsPerDay &&
            tracker.minuteRequests < config.rateLimit.requestsPerMinute;
    }

    if (apiName === 'FINNHUB') {
        if (now - tracker.lastMinuteReset > 60000) {
            tracker.minuteRequests = 0;
            tracker.lastMinuteReset = now;
        }
        return tracker.minuteRequests < config.rateLimit.requestsPerMinute;
    }

    if (apiName === 'MARKETSTACK') {
        const currentMonth = new Date().getMonth().toString();
        if (tracker.lastMonthReset !== currentMonth) {
            tracker.monthlyRequests = 0;
            tracker.lastMonthReset = currentMonth;
            localStorage.setItem('marketstack_monthly', '0');
            localStorage.setItem('marketstack_month', currentMonth);
        }
        if (now - tracker.lastSecondReset > 1000) {
            tracker.secondRequests = 0;
            tracker.lastSecondReset = now;
        }
        return tracker.monthlyRequests < config.rateLimit.requestsPerMonth &&
            tracker.secondRequests < config.rateLimit.requestsPerSecond;
    }

    return true;
}

/**
 * Record API usage
 */
function recordUsage(apiName) {
    const tracker = usageTracker[apiName];

    if (apiName === 'FMP') {
        tracker.dailyRequests++;
        tracker.minuteRequests++;
    } else if (apiName === 'FINNHUB') {
        tracker.minuteRequests++;
    } else if (apiName === 'MARKETSTACK') {
        tracker.monthlyRequests++;
        tracker.secondRequests++;
        localStorage.setItem('marketstack_monthly', tracker.monthlyRequests.toString());
    }
}

/**
 * Get cache key
 */
function getCacheKey(apiName, endpoint, params) {
    return `${apiName}:${endpoint}:${JSON.stringify(params)}`;
}

/**
 * Check cache
 */
function getFromCache(key, dataType) {
    const cached = responseCache.get(key);
    if (!cached) return null;

    const maxAge = CACHE_DURATION[dataType] || 5 * 60 * 1000;
    if (Date.now() - cached.timestamp > maxAge) {
        responseCache.delete(key);
        return null;
    }

    return cached.data;
}

/**
 * Set cache
 */
function setCache(key, data) {
    responseCache.set(key, {
        data,
        timestamp: Date.now()
    });
}

/**
 * Generic API fetch with error handling
 */
async function fetchFromAPI(apiName, endpoint, dataType = 'default') {
    const cacheKey = getCacheKey(apiName, endpoint, {});
    const cached = getFromCache(cacheKey, dataType);
    if (cached) {
        console.log(`[Cache Hit] ${apiName}: ${endpoint}`);
        return cached;
    }

    if (!checkRateLimit(apiName)) {
        console.warn(`[Rate Limit] ${apiName} rate limit reached`);
        return null;
    }

    const config = API_CONFIG[apiName];
    let url;

    if (apiName === 'FMP') {
        url = `${config.baseUrl}${endpoint}${endpoint.includes('?') ? '&' : '?'}apikey=${config.key}`;
    } else if (apiName === 'FINNHUB') {
        url = `${config.baseUrl}${endpoint}${endpoint.includes('?') ? '&' : '?'}token=${config.key}`;
    } else if (apiName === 'MARKETSTACK') {
        url = `${config.baseUrl}${endpoint}${endpoint.includes('?') ? '&' : '?'}access_key=${config.key}`;
    }

    try {
        console.log(`[API Call] ${apiName}: ${endpoint}`);
        const response = await fetch(url);
        recordUsage(apiName);

        if (!response.ok) {
            throw new Error(`${apiName} error: ${response.status}`);
        }

        const data = await response.json();
        setCache(cacheKey, data);
        return data;
    } catch (error) {
        console.error(`[API Error] ${apiName}:`, error);
        return null;
    }
}

/**
 * Select best API for a given data type
 */
function selectBestAPI(dataType, requiredAPIs = null) {
    const available = [];

    for (const [apiName, config] of Object.entries(API_CONFIG)) {
        if (requiredAPIs && !requiredAPIs.includes(apiName)) continue;
        if (!config.capabilities.includes(dataType)) continue;
        if (!checkRateLimit(apiName)) continue;

        const priority = config.priority[dataType] || 99;
        available.push({ apiName, priority });
    }

    available.sort((a, b) => a.priority - b.priority);
    return available[0]?.apiName || null;
}

// ===== API-SPECIFIC IMPLEMENTATIONS =====

/**
 * FMP API Functions
 */
const FMP = {
    async searchCompanies(query) {
        const data = await fetchFromAPI('FMP', `/search-symbol?query=${encodeURIComponent(query)}`, 'search');
        return Array.isArray(data) ? data.slice(0, 10) : [];
    },

    async getProfile(symbol) {
        const data = await fetchFromAPI('FMP', `/profile?symbol=${symbol}`, 'profile');
        return Array.isArray(data) ? data[0] : data;
    },

    async getQuote(symbol) {
        const data = await fetchFromAPI('FMP', `/quote?symbol=${symbol}`, 'quote');
        return Array.isArray(data) ? data[0] : data;
    },

    async getIncomeStatement(symbol, period = 'annual', limit = 50) {
        const endpoint = period === 'quarter'
            ? `/income-statement?symbol=${symbol}&period=quarter&limit=${limit}`
            : `/income-statement?symbol=${symbol}&limit=${limit}`;
        const data = await fetchFromAPI('FMP', endpoint, 'fundamentals');
        return Array.isArray(data) ? data.reverse() : [];
    },

    async getBalanceSheet(symbol, period = 'annual', limit = 50) {
        const endpoint = period === 'quarter'
            ? `/balance-sheet-statement?symbol=${symbol}&period=quarter&limit=${limit}`
            : `/balance-sheet-statement?symbol=${symbol}&limit=${limit}`;
        const data = await fetchFromAPI('FMP', endpoint, 'fundamentals');
        return Array.isArray(data) ? data.reverse() : [];
    },

    async getCashFlow(symbol, period = 'annual', limit = 50) {
        const endpoint = period === 'quarter'
            ? `/cash-flow-statement?symbol=${symbol}&period=quarter&limit=${limit}`
            : `/cash-flow-statement?symbol=${symbol}&limit=${limit}`;
        const data = await fetchFromAPI('FMP', endpoint, 'fundamentals');
        return Array.isArray(data) ? data.reverse() : [];
    },

    async getKeyMetrics(symbol, period = 'annual', limit = 50) {
        const endpoint = period === 'quarter'
            ? `/key-metrics?symbol=${symbol}&period=quarter&limit=${limit}`
            : `/key-metrics?symbol=${symbol}&limit=${limit}`;
        const data = await fetchFromAPI('FMP', endpoint, 'fundamentals');
        return Array.isArray(data) ? data.reverse() : [];
    },

    async getFinancialRatios(symbol, period = 'annual', limit = 50) {
        const endpoint = period === 'quarter'
            ? `/ratios?symbol=${symbol}&period=quarter&limit=${limit}`
            : `/ratios?symbol=${symbol}&limit=${limit}`;
        const data = await fetchFromAPI('FMP', endpoint, 'fundamentals');
        return Array.isArray(data) ? data.reverse() : [];
    }
};

/**
 * Finnhub API Functions
 */
const FINNHUB = {
    async getProfile(symbol) {
        const data = await fetchFromAPI('FINNHUB', `/stock/profile2?symbol=${symbol}`, 'profile');
        return data;
    },

    async getQuote(symbol) {
        const data = await fetchFromAPI('FINNHUB', `/quote?symbol=${symbol}`, 'quote');
        if (data) {
            // Transform to match FMP format
            return {
                price: data.c,
                change: data.d,
                changesPercentage: data.dp,
                dayHigh: data.h,
                dayLow: data.l,
                open: data.o,
                previousClose: data.pc,
                timestamp: data.t
            };
        }
        return null;
    },

    async getCompanyNews(symbol, fromDate = null, toDate = null) {
        const from = fromDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const to = toDate || new Date().toISOString().split('T')[0];
        const data = await fetchFromAPI('FINNHUB', `/company-news?symbol=${symbol}&from=${from}&to=${to}`, 'news');
        return Array.isArray(data) ? data.slice(0, 20) : [];
    },

    async getRecommendations(symbol) {
        const data = await fetchFromAPI('FINNHUB', `/stock/recommendation?symbol=${symbol}`, 'recommendation');
        return Array.isArray(data) ? data : [];
    },

    async getPriceTarget(symbol) {
        const data = await fetchFromAPI('FINNHUB', `/stock/price-target?symbol=${symbol}`, 'recommendation');
        return data;
    },

    async getPeers(symbol) {
        const data = await fetchFromAPI('FINNHUB', `/stock/peers?symbol=${symbol}`, 'profile');
        return Array.isArray(data) ? data : [];
    },

    async getBasicFinancials(symbol) {
        const data = await fetchFromAPI('FINNHUB', `/stock/metric?symbol=${symbol}&metric=all`, 'fundamentals');
        return data;
    },

    async getEarningsCalendar(symbol) {
        const from = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const to = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const data = await fetchFromAPI('FINNHUB', `/calendar/earnings?symbol=${symbol}&from=${from}&to=${to}`, 'fundamentals');
        return data?.earningsCalendar || [];
    }
};

/**
 * Marketstack API Functions
 */
const MARKETSTACK = {
    async getEOD(symbol, dateFrom = null, dateTo = null) {
        const from = dateFrom || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const to = dateTo || new Date().toISOString().split('T')[0];
        const data = await fetchFromAPI('MARKETSTACK', `/eod?symbols=${symbol}&date_from=${from}&date_to=${to}`, 'historicalPrices');
        return data?.data || [];
    },

    async getLatestEOD(symbol) {
        const data = await fetchFromAPI('MARKETSTACK', `/eod/latest?symbols=${symbol}`, 'historicalPrices');
        return data?.data?.[0] || null;
    },

    async getSplits(symbol) {
        const data = await fetchFromAPI('MARKETSTACK', `/splits?symbols=${symbol}`, 'splits');
        return data?.data || [];
    },

    async getDividends(symbol) {
        const data = await fetchFromAPI('MARKETSTACK', `/dividends?symbols=${symbol}`, 'dividends');
        return data?.data || [];
    }
};

// ===== HIGH-LEVEL ORCHESTRATION =====

/**
 * Get comprehensive company data using all available APIs
 */
export async function getComprehensiveData(symbol, period = 'annual', limit = 50) {
    console.log(`[API Manager] Fetching comprehensive data for ${symbol}`);

    const results = {
        profile: null,
        quote: null,
        incomeStatement: [],
        balanceSheet: [],
        cashFlow: [],
        keyMetrics: [],
        ratios: [],
        news: [],
        recommendations: [],
        priceTarget: null,
        peers: [],
        historicalPrices: [],
        splits: [],
        dividends: [],
        basicFinancials: null
    };

    // Define fetch strategies - which API to use for each data type
    const fetchStrategies = {
        // FMP - Primary for fundamentals
        fundamentals: async () => {
            const [income, balance, cash, metrics, ratiosData] = await Promise.all([
                FMP.getIncomeStatement(symbol, period, limit),
                FMP.getBalanceSheet(symbol, period, limit),
                FMP.getCashFlow(symbol, period, limit),
                FMP.getKeyMetrics(symbol, period, limit),
                FMP.getFinancialRatios(symbol, period, limit)
            ]);
            results.incomeStatement = income;
            results.balanceSheet = balance;
            results.cashFlow = cash;
            results.keyMetrics = metrics;
            results.ratios = ratiosData;
        },

        // Combined profile - try FMP first, fallback to Finnhub
        profile: async () => {
            results.profile = await FMP.getProfile(symbol);
            if (!results.profile) {
                results.profile = await FINNHUB.getProfile(symbol);
            }
        },

        // Quote - prefer Finnhub for real-time
        quote: async () => {
            results.quote = await FINNHUB.getQuote(symbol);
            if (!results.quote) {
                results.quote = await FMP.getQuote(symbol);
            }
        },

        // Finnhub exclusive data
        finnhubData: async () => {
            const [news, recommendations, priceTarget, peers, basicFinancials] = await Promise.all([
                FINNHUB.getCompanyNews(symbol),
                FINNHUB.getRecommendations(symbol),
                FINNHUB.getPriceTarget(symbol),
                FINNHUB.getPeers(symbol),
                FINNHUB.getBasicFinancials(symbol)
            ]);
            results.news = news;
            results.recommendations = recommendations;
            results.priceTarget = priceTarget;
            results.peers = peers;
            results.basicFinancials = basicFinancials;
        },

        // Marketstack - conservative usage due to low monthly limit
        marketstackData: async () => {
            // Only fetch if we have budget
            if (checkRateLimit('MARKETSTACK') && usageTracker.MARKETSTACK.monthlyRequests < 80) {
                const [splits, dividends] = await Promise.all([
                    MARKETSTACK.getSplits(symbol),
                    MARKETSTACK.getDividends(symbol)
                ]);
                results.splits = splits;
                results.dividends = dividends;
            }
        }
    };

    // Execute all strategies in parallel
    try {
        await Promise.all([
            fetchStrategies.fundamentals(),
            fetchStrategies.profile(),
            fetchStrategies.quote(),
            fetchStrategies.finnhubData(),
            fetchStrategies.marketstackData()
        ]);
    } catch (error) {
        console.error('[API Manager] Error fetching comprehensive data:', error);
    }

    return results;
}

/**
 * Search companies - use FMP (best search capability)
 */
export async function searchCompanies(query) {
    return FMP.searchCompanies(query);
}

/**
 * Get all financial data (backward compatible with existing code)
 */
export async function getAllFinancialData(symbol, period = 'annual', limit = 50) {
    const [
        profile,
        quote,
        incomeStatement,
        balanceSheet,
        cashFlow,
        keyMetrics,
        ratios
    ] = await Promise.all([
        FMP.getProfile(symbol),
        FMP.getQuote(symbol),
        FMP.getIncomeStatement(symbol, period, limit),
        FMP.getBalanceSheet(symbol, period, limit),
        FMP.getCashFlow(symbol, period, limit),
        FMP.getKeyMetrics(symbol, period, limit),
        FMP.getFinancialRatios(symbol, period, limit)
    ]);

    return {
        profile,
        quote,
        incomeStatement,
        balanceSheet,
        cashFlow,
        keyMetrics,
        ratios
    };
}

/**
 * Get API usage statistics
 */
export function getAPIUsageStats() {
    return {
        FMP: {
            name: API_CONFIG.FMP.name,
            dailyUsed: usageTracker.FMP.dailyRequests,
            dailyLimit: API_CONFIG.FMP.rateLimit.requestsPerDay,
            dailyRemaining: API_CONFIG.FMP.rateLimit.requestsPerDay - usageTracker.FMP.dailyRequests
        },
        FINNHUB: {
            name: API_CONFIG.FINNHUB.name,
            minuteUsed: usageTracker.FINNHUB.minuteRequests,
            minuteLimit: API_CONFIG.FINNHUB.rateLimit.requestsPerMinute
        },
        MARKETSTACK: {
            name: API_CONFIG.MARKETSTACK.name,
            monthlyUsed: usageTracker.MARKETSTACK.monthlyRequests,
            monthlyLimit: API_CONFIG.MARKETSTACK.rateLimit.requestsPerMonth,
            monthlyRemaining: API_CONFIG.MARKETSTACK.rateLimit.requestsPerMonth - usageTracker.MARKETSTACK.monthlyRequests
        }
    };
}

// Export individual API modules for direct access
export { FMP, FINNHUB, MARKETSTACK };
