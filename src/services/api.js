// Financial Modeling Prep API Service
const API_KEY = 'Kz51D2WEn3beZFzMOCXezvens9jmz5DY';
const BASE_URL = 'https://financialmodelingprep.com/stable';

// Maximum periods to request (API allows up to 100+)
const DEFAULT_MAX_PERIODS = 50;

/**
 * Fetch wrapper with error handling
 */
async function fetchAPI(endpoint) {
    const url = `${BASE_URL}${endpoint}${endpoint.includes('?') ? '&' : '?'}apikey=${API_KEY}`;

    try {
        const response = await fetch(url);

        if (!response.ok) {
            if (response.status === 403) {
                throw new Error('API key לא תקין או חסר');
            }
            if (response.status === 429) {
                throw new Error('חרגת ממגבלת הבקשות היומית. נסה שוב מחר.');
            }
            if (response.status === 402) {
                console.warn(`402 error for endpoint: ${endpoint} - may require premium plan`);
                return []; // Return empty array for premium-only endpoints
            }
            throw new Error(`שגיאת שרת: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

/**
 * Safe fetch - catches errors and returns empty array
 */
async function safeFetchAPI(endpoint) {
    try {
        return await fetchAPI(endpoint);
    } catch (error) {
        console.warn('Safe fetch failed for:', endpoint, error);
        return [];
    }
}

/**
 * Search for companies by name or symbol
 */
export async function searchCompanies(query) {
    if (!query || query.length < 1) return [];

    const data = await fetchAPI(`/search-symbol?query=${encodeURIComponent(query)}`);
    return Array.isArray(data) ? data.slice(0, 10) : [];
}

/**
 * Get company profile
 */
export async function getCompanyProfile(symbol) {
    const data = await fetchAPI(`/profile?symbol=${symbol}`);
    return Array.isArray(data) ? data[0] : data;
}

/**
 * Get real-time stock quote
 */
export async function getQuote(symbol) {
    const data = await fetchAPI(`/quote?symbol=${symbol}`);
    return Array.isArray(data) ? data[0] : data;
}

/**
 * Get income statement (annual or quarterly)
 * @param {string} symbol - Stock symbol
 * @param {string} period - 'annual' or 'quarter'
 * @param {number} limit - Number of periods to fetch
 */
export async function getIncomeStatement(symbol, period = 'annual', limit = DEFAULT_MAX_PERIODS) {
    const endpoint = period === 'quarter'
        ? `/income-statement?symbol=${symbol}&period=quarter&limit=${limit}`
        : `/income-statement?symbol=${symbol}&limit=${limit}`;

    const data = await fetchAPI(endpoint);
    return Array.isArray(data) ? data.reverse() : [];
}

/**
 * Get balance sheet (annual or quarterly)
 * @param {string} symbol - Stock symbol
 * @param {string} period - 'annual' or 'quarter'
 * @param {number} limit - Number of periods to fetch
 */
export async function getBalanceSheet(symbol, period = 'annual', limit = DEFAULT_MAX_PERIODS) {
    const endpoint = period === 'quarter'
        ? `/balance-sheet-statement?symbol=${symbol}&period=quarter&limit=${limit}`
        : `/balance-sheet-statement?symbol=${symbol}&limit=${limit}`;

    const data = await fetchAPI(endpoint);
    return Array.isArray(data) ? data.reverse() : [];
}

/**
 * Get cash flow statement (annual or quarterly)
 * @param {string} symbol - Stock symbol
 * @param {string} period - 'annual' or 'quarter'
 * @param {number} limit - Number of periods to fetch
 */
export async function getCashFlow(symbol, period = 'annual', limit = DEFAULT_MAX_PERIODS) {
    const endpoint = period === 'quarter'
        ? `/cash-flow-statement?symbol=${symbol}&period=quarter&limit=${limit}`
        : `/cash-flow-statement?symbol=${symbol}&limit=${limit}`;

    const data = await fetchAPI(endpoint);
    return Array.isArray(data) ? data.reverse() : [];
}

/**
 * Get key metrics (PE, ROE, ROA, etc.)
 * @param {string} symbol - Stock symbol
 * @param {string} period - 'annual' or 'quarter'
 * @param {number} limit - Number of periods to fetch
 * Note: Quarterly metrics may require premium plan
 */
export async function getKeyMetrics(symbol, period = 'annual', limit = DEFAULT_MAX_PERIODS) {
    // Quarterly key metrics may not be available in free tier
    if (period === 'quarter') {
        const data = await safeFetchAPI(`/key-metrics?symbol=${symbol}&period=quarter&limit=${limit}`);
        return Array.isArray(data) ? data.reverse() : [];
    }

    const data = await fetchAPI(`/key-metrics?symbol=${symbol}&limit=${limit}`);
    return Array.isArray(data) ? data.reverse() : [];
}

/**
 * Get financial ratios
 * @param {string} symbol - Stock symbol
 * @param {string} period - 'annual' or 'quarter'
 * @param {number} limit - Number of periods to fetch
 * Note: Quarterly ratios may require premium plan
 */
export async function getFinancialRatios(symbol, period = 'annual', limit = DEFAULT_MAX_PERIODS) {
    // Quarterly ratios may not be available in free tier
    if (period === 'quarter') {
        const data = await safeFetchAPI(`/ratios?symbol=${symbol}&period=quarter&limit=${limit}`);
        return Array.isArray(data) ? data.reverse() : [];
    }

    const data = await fetchAPI(`/ratios?symbol=${symbol}&limit=${limit}`);
    return Array.isArray(data) ? data.reverse() : [];
}

/**
 * Get all financial data for a company
 * @param {string} symbol - Stock symbol
 * @param {string} period - 'annual' or 'quarter'
 * @param {number} limit - Number of periods to fetch
 */
export async function getAllFinancialData(symbol, period = 'annual', limit = DEFAULT_MAX_PERIODS) {
    try {
        const [
            profile,
            quote,
            incomeStatement,
            balanceSheet,
            cashFlow,
            keyMetrics,
            ratios
        ] = await Promise.all([
            getCompanyProfile(symbol),
            getQuote(symbol),
            getIncomeStatement(symbol, period, limit),
            getBalanceSheet(symbol, period, limit),
            getCashFlow(symbol, period, limit),
            getKeyMetrics(symbol, period, limit),
            getFinancialRatios(symbol, period, limit)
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
    } catch (error) {
        console.error('Error fetching all financial data:', error);
        throw error;
    }
}
