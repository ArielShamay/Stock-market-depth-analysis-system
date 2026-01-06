import { Chart, registerables } from 'chart.js';
import { searchCompanies, getComprehensiveData, getAllFinancialData, getAPIUsageStats } from './services/apiManager.js';
import { formatCurrency, formatPercent, formatNumber, formatPeriodLabel, getValueColor } from './utils/formatters.js';

// Register Chart.js components
Chart.register(...registerables);

// Set Chart.js defaults for dark theme
Chart.defaults.color = '#a0a0c0';
Chart.defaults.borderColor = 'rgba(255, 255, 255, 0.08)';
Chart.defaults.font.family = "'Inter', sans-serif";

// State
let currentSymbol = null;
let currentPeriod = 'annual';
let currentTimeRange = 5; // Default: 5 years
let financialData = null;
let charts = {};
let searchDebounceTimer = null;
let useComprehensiveData = true; // Use multi-API data fetching

// DOM Elements
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
const welcomeState = document.getElementById('welcomeState');
const loadingState = document.getElementById('loadingState');
const errorState = document.getElementById('errorState');
const dashboardContent = document.getElementById('dashboardContent');
const errorMessage = document.getElementById('errorMessage');
const retryBtn = document.getElementById('retryBtn');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    setupAPIPanel();
    updateLastUpdate();
});

function setupEventListeners() {
    // Search input
    searchInput.addEventListener('input', handleSearchInput);
    searchInput.addEventListener('focus', () => {
        if (searchResults.children.length > 0) {
            searchResults.classList.add('active');
        }
    });

    // Close search results when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-wrapper')) {
            searchResults.classList.remove('active');
        }
    });

    // Popular stock chips
    document.querySelectorAll('.stock-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const symbol = chip.dataset.symbol;
            loadCompanyData(symbol);
        });
    });

    // Period toggle
    document.querySelectorAll('.period-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.classList.contains('active')) return;

            document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            currentPeriod = btn.dataset.period;
            if (currentSymbol) {
                loadCompanyData(currentSymbol);
            }
        });
    });

    // Time range toggle
    document.querySelectorAll('.time-range-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.classList.contains('active')) return;

            document.querySelectorAll('.time-range-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const years = btn.dataset.years;
            currentTimeRange = years === 'max' ? 50 : parseInt(years);
            if (currentSymbol) {
                loadCompanyData(currentSymbol);
            }
        });
    });

    // Retry button
    retryBtn.addEventListener('click', () => {
        if (currentSymbol) {
            loadCompanyData(currentSymbol);
        }
    });
}

function setupAPIPanel() {
    const toggleBtn = document.getElementById('toggleApiPanel');
    const content = document.getElementById('apiUsageContent');

    if (toggleBtn && content) {
        toggleBtn.addEventListener('click', () => {
            content.classList.toggle('hidden');
            updateAPIUsageDisplay();
        });
    }
}

function updateAPIUsageDisplay() {
    const stats = getAPIUsageStats();

    // FMP
    const fmpBar = document.getElementById('fmpUsageBar');
    const fmpText = document.getElementById('fmpUsageText');
    if (fmpBar && fmpText) {
        const fmpPercent = (stats.FMP.dailyUsed / stats.FMP.dailyLimit) * 100;
        fmpBar.style.width = `${Math.min(fmpPercent, 100)}%`;
        fmpText.textContent = `${stats.FMP.dailyUsed}/${stats.FMP.dailyLimit} יומי`;
    }

    // Finnhub
    const finnhubBar = document.getElementById('finnhubUsageBar');
    const finnhubText = document.getElementById('finnhubUsageText');
    if (finnhubBar && finnhubText) {
        const finnhubPercent = (stats.FINNHUB.minuteUsed / stats.FINNHUB.minuteLimit) * 100;
        finnhubBar.style.width = `${Math.min(finnhubPercent, 100)}%`;
        finnhubText.textContent = `${stats.FINNHUB.minuteUsed}/${stats.FINNHUB.minuteLimit} לדקה`;
    }

    // Marketstack
    const marketstackBar = document.getElementById('marketstackUsageBar');
    const marketstackText = document.getElementById('marketstackUsageText');
    if (marketstackBar && marketstackText) {
        const marketstackPercent = (stats.MARKETSTACK.monthlyUsed / stats.MARKETSTACK.monthlyLimit) * 100;
        marketstackBar.style.width = `${Math.min(marketstackPercent, 100)}%`;
        marketstackText.textContent = `${stats.MARKETSTACK.monthlyUsed}/${stats.MARKETSTACK.monthlyLimit} חודשי`;
    }
}

async function handleSearchInput(e) {
    const query = e.target.value.trim();

    if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
    }

    if (query.length < 1) {
        searchResults.classList.remove('active');
        searchResults.innerHTML = '';
        return;
    }

    searchDebounceTimer = setTimeout(async () => {
        try {
            const results = await searchCompanies(query);
            displaySearchResults(results);
        } catch (error) {
            console.error('Search error:', error);
        }
    }, 300);
}

function displaySearchResults(results) {
    if (results.length === 0) {
        searchResults.classList.remove('active');
        searchResults.innerHTML = '';
        return;
    }

    searchResults.innerHTML = results.map(item => `
    <div class="search-result-item" data-symbol="${item.symbol}">
      <span class="search-result-symbol">${item.symbol}</span>
      <span class="search-result-name">${item.name || ''}</span>
    </div>
  `).join('');

    searchResults.classList.add('active');

    // Add click handlers
    searchResults.querySelectorAll('.search-result-item').forEach(item => {
        item.addEventListener('click', () => {
            const symbol = item.dataset.symbol;
            searchInput.value = symbol;
            searchResults.classList.remove('active');
            loadCompanyData(symbol);
        });
    });
}

async function loadCompanyData(symbol) {
    currentSymbol = symbol;
    showState('loading');

    try {
        // Calculate the limit based on period and time range
        const limit = currentPeriod === 'quarter'
            ? currentTimeRange * 4
            : currentTimeRange;

        if (useComprehensiveData) {
            // Use multi-API data fetching
            financialData = await getComprehensiveData(symbol, currentPeriod, limit);
        } else {
            // Fallback to FMP only
            financialData = await getAllFinancialData(symbol, currentPeriod, limit);
        }

        if (!financialData.profile) {
            throw new Error('לא נמצאו נתונים עבור חברה זו');
        }

        displayCompanyData();
        showState('dashboard');
        updateLastUpdate();
        updateAPIUsageDisplay();
    } catch (error) {
        console.error('Error loading company data:', error);
        errorMessage.textContent = error.message || 'שגיאה בטעינת הנתונים. נסה שוב מאוחר יותר.';
        showState('error');
    }
}

function showState(state) {
    welcomeState.classList.add('hidden');
    loadingState.classList.add('hidden');
    errorState.classList.add('hidden');
    dashboardContent.classList.add('hidden');

    switch (state) {
        case 'welcome':
            welcomeState.classList.remove('hidden');
            break;
        case 'loading':
            loadingState.classList.remove('hidden');
            break;
        case 'error':
            errorState.classList.remove('hidden');
            break;
        case 'dashboard':
            dashboardContent.classList.remove('hidden');
            break;
    }
}

function displayCompanyData() {
    const { profile, quote, incomeStatement, balanceSheet, cashFlow, keyMetrics, ratios,
        news, recommendations, priceTarget, peers, splits, dividends } = financialData;

    // Company Header
    displayCompanyHeader(profile, quote);

    // Key Metrics Cards
    displayKeyMetrics(profile, quote, keyMetrics, ratios);

    // Charts
    createAllCharts(incomeStatement, balanceSheet, cashFlow, keyMetrics, ratios);

    // Enhanced Data from Finnhub
    displayAnalystSection(priceTarget, recommendations, peers);
    displayNewsSection(news);

    // Events from Marketstack
    displayEventsSection(splits, dividends);
}

function displayCompanyHeader(profile, quote) {
    const companyLogo = document.getElementById('companyLogo');
    const companyName = document.getElementById('companyName');
    const companySymbol = document.getElementById('companySymbol');
    const companyIndustry = document.getElementById('companyIndustry');
    const currentPrice = document.getElementById('currentPrice');
    const priceChange = document.getElementById('priceChange');

    companyLogo.src = profile.image || profile.logo || '';
    companyLogo.alt = profile.companyName || profile.name || '';
    companyName.textContent = profile.companyName || profile.name || profile.symbol;
    companySymbol.textContent = profile.symbol || profile.ticker;
    companyIndustry.textContent = `${profile.sector || profile.finnhubIndustry || ''} ${profile.industry ? '• ' + profile.industry : ''}`;

    if (quote) {
        currentPrice.textContent = formatCurrency(quote.price || quote.c);

        const change = quote.change || quote.d || 0;
        const changePercent = quote.changesPercentage || quote.dp || 0;
        priceChange.textContent = `${change >= 0 ? '+' : ''}${change.toFixed(2)} (${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%)`;
        priceChange.className = `price-change ${change >= 0 ? 'positive' : 'negative'}`;
    }
}

function displayKeyMetrics(profile, quote, keyMetrics, ratios) {
    const metricsGrid = document.getElementById('metricsGrid');
    const latestMetrics = keyMetrics[keyMetrics.length - 1] || {};
    const latestRatios = ratios[ratios.length - 1] || {};

    const metrics = [
        { label: 'שווי שוק', value: formatCurrency(profile.marketCap || profile.marketCapitalization, true) },
        { label: 'מכפיל רווח (P/E)', value: latestRatios.priceToEarningsRatio ? latestRatios.priceToEarningsRatio.toFixed(2) : 'N/A' },
        { label: 'מכפיל מכירות (P/S)', value: latestRatios.priceToSalesRatio ? latestRatios.priceToSalesRatio.toFixed(2) : 'N/A' },
        { label: 'מכפיל הון (P/B)', value: latestRatios.priceToBookRatio ? latestRatios.priceToBookRatio.toFixed(2) : 'N/A' },
        { label: 'תשואת דיבידנד', value: latestRatios.dividendYield ? `${(latestRatios.dividendYield * 100).toFixed(2)}%` : 'N/A' },
        { label: 'EPS', value: latestRatios.netIncomePerShare ? `$${latestRatios.netIncomePerShare.toFixed(2)}` : 'N/A' },
        { label: 'ROE', value: latestMetrics.returnOnEquity ? `${(latestMetrics.returnOnEquity * 100).toFixed(1)}%` : 'N/A' },
        { label: 'ROA', value: latestMetrics.returnOnAssets ? `${(latestMetrics.returnOnAssets * 100).toFixed(1)}%` : 'N/A' },
    ];

    metricsGrid.innerHTML = metrics.map(metric => `
    <div class="metric-card">
      <div class="metric-label">${metric.label}</div>
      <div class="metric-value">${metric.value}</div>
    </div>
  `).join('');
}

function displayAnalystSection(priceTarget, recommendations, peers) {
    const analystSection = document.getElementById('analystSection');

    // Check if we have any analyst data
    if (!priceTarget && (!recommendations || recommendations.length === 0) && (!peers || peers.length === 0)) {
        analystSection.classList.add('hidden');
        return;
    }

    analystSection.classList.remove('hidden');

    // Price Target
    if (priceTarget) {
        document.getElementById('targetHigh').textContent = priceTarget.targetHigh ? `$${priceTarget.targetHigh.toFixed(2)}` : '-';
        document.getElementById('targetMean').textContent = priceTarget.targetMean ? `$${priceTarget.targetMean.toFixed(2)}` : '-';
        document.getElementById('targetLow').textContent = priceTarget.targetLow ? `$${priceTarget.targetLow.toFixed(2)}` : '-';
        document.getElementById('targetAnalysts').textContent = priceTarget.numberAnalysts || '-';
    }

    // Recommendations
    const recBars = document.getElementById('recommendationBars');
    if (recommendations && recommendations.length > 0) {
        const latest = recommendations[0];
        const total = (latest.strongBuy || 0) + (latest.buy || 0) + (latest.hold || 0) +
            (latest.sell || 0) + (latest.strongSell || 0);

        const recData = [
            { label: 'קנייה חזקה', key: 'strongBuy', value: latest.strongBuy || 0, class: 'strong-buy' },
            { label: 'קנייה', key: 'buy', value: latest.buy || 0, class: 'buy' },
            { label: 'החזקה', key: 'hold', value: latest.hold || 0, class: 'hold' },
            { label: 'מכירה', key: 'sell', value: latest.sell || 0, class: 'sell' },
            { label: 'מכירה חזקה', key: 'strongSell', value: latest.strongSell || 0, class: 'strong-sell' }
        ];

        recBars.innerHTML = recData.map(rec => `
            <div class="rec-bar-item">
                <span class="rec-label">${rec.label}</span>
                <div class="rec-bar">
                    <div class="rec-bar-fill ${rec.class}" style="width: ${total > 0 ? (rec.value / total * 100) : 0}%"></div>
                </div>
                <span class="rec-count">${rec.value}</span>
            </div>
        `).join('');
    } else {
        recBars.innerHTML = '<div class="no-data">אין נתוני המלצות</div>';
    }

    // Peers
    const peersList = document.getElementById('peersList');
    if (peers && peers.length > 0) {
        peersList.innerHTML = peers.slice(0, 10).map(peer => `
            <button class="peer-chip" data-symbol="${peer}">${peer}</button>
        `).join('');

        // Add click handlers for peer chips
        peersList.querySelectorAll('.peer-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const symbol = chip.dataset.symbol;
                searchInput.value = symbol;
                loadCompanyData(symbol);
            });
        });
    } else {
        peersList.innerHTML = '<div class="no-data">אין נתונים</div>';
    }
}

function displayNewsSection(news) {
    const newsSection = document.getElementById('newsSection');
    const newsList = document.getElementById('newsList');

    if (!news || news.length === 0) {
        newsSection.classList.add('hidden');
        return;
    }

    newsSection.classList.remove('hidden');

    newsList.innerHTML = news.slice(0, 6).map(item => {
        const date = new Date(item.datetime * 1000);
        const formattedDate = date.toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });

        return `
            <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="news-item">
                ${item.image ? `<img src="${item.image}" alt="" class="news-image" onerror="this.style.display='none'">` : ''}
                <div class="news-content">
                    <div class="news-headline">${item.headline}</div>
                    <div class="news-meta">
                        <span class="news-source">${item.source}</span>
                        <span class="news-date">${formattedDate}</span>
                    </div>
                </div>
            </a>
        `;
    }).join('');
}

function displayEventsSection(splits, dividends) {
    const eventsSection = document.getElementById('eventsSection');

    if ((!splits || splits.length === 0) && (!dividends || dividends.length === 0)) {
        eventsSection.classList.add('hidden');
        return;
    }

    eventsSection.classList.remove('hidden');

    // Splits
    const splitsList = document.getElementById('splitsList');
    if (splits && splits.length > 0) {
        splitsList.innerHTML = splits.slice(0, 10).map(split => `
            <div class="event-item">
                <span class="event-date">${split.date}</span>
                <span class="event-value split">${split.split_factor || split.splitFactor}:1</span>
            </div>
        `).join('');
    } else {
        splitsList.innerHTML = '<div class="no-data">אין היסטוריית פיצולים</div>';
    }

    // Dividends
    const dividendsList = document.getElementById('dividendsList');
    if (dividends && dividends.length > 0) {
        dividendsList.innerHTML = dividends.slice(0, 10).map(div => `
            <div class="event-item">
                <span class="event-date">${div.date}</span>
                <span class="event-value dividend">$${div.dividend || div.amount}</span>
            </div>
        `).join('');
    } else {
        dividendsList.innerHTML = '<div class="no-data">אין היסטוריית דיבידנדים</div>';
    }
}


function createAllCharts(incomeStatement, balanceSheet, cashFlow, keyMetrics, ratios) {
    // Destroy existing charts
    Object.values(charts).forEach(chart => chart.destroy());
    charts = {};

    const labels = incomeStatement.map(item => formatPeriodLabel(item.date, currentPeriod));

    // Revenue Chart
    charts.revenue = createBarChart('revenueChart', {
        labels,
        datasets: [{
            label: 'Revenue',
            data: incomeStatement.map(item => item.revenue),
            backgroundColor: 'rgba(59, 130, 246, 0.8)',
            borderColor: 'rgba(59, 130, 246, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, formatCurrency);

    // Net Income Chart
    charts.netIncome = createBarChart('netIncomeChart', {
        labels,
        datasets: [{
            label: 'Net Income',
            data: incomeStatement.map(item => item.netIncome),
            backgroundColor: incomeStatement.map(item =>
                item.netIncome >= 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(239, 68, 68, 0.8)'
            ),
            borderColor: incomeStatement.map(item =>
                item.netIncome >= 0 ? 'rgba(16, 185, 129, 1)' : 'rgba(239, 68, 68, 1)'
            ),
            borderWidth: 1,
            borderRadius: 4
        }]
    }, formatCurrency);

    // Gross Margin Chart
    charts.grossMargin = createBarChart('grossMarginChart', {
        labels,
        datasets: [{
            label: 'Gross Margin %',
            data: incomeStatement.map(item =>
                item.revenue ? ((item.grossProfit / item.revenue) * 100) : 0
            ),
            backgroundColor: 'rgba(139, 92, 246, 0.8)',
            borderColor: 'rgba(139, 92, 246, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => `${val.toFixed(1)}%`);

    // Operating Margin Chart
    charts.operatingMargin = createBarChart('operatingMarginChart', {
        labels,
        datasets: [{
            label: 'Operating Margin %',
            data: incomeStatement.map(item =>
                item.revenue ? ((item.operatingIncome / item.revenue) * 100) : 0
            ),
            backgroundColor: 'rgba(245, 158, 11, 0.8)',
            borderColor: 'rgba(245, 158, 11, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => `${val.toFixed(1)}%`);

    // Net Profit Margin Chart
    charts.netMargin = createBarChart('netMarginChart', {
        labels,
        datasets: [{
            label: 'Net Margin %',
            data: incomeStatement.map(item =>
                item.revenue ? ((item.netIncome / item.revenue) * 100) : 0
            ),
            backgroundColor: 'rgba(236, 72, 153, 0.8)',
            borderColor: 'rgba(236, 72, 153, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => `${val.toFixed(1)}%`);

    // EPS Chart
    charts.eps = createBarChart('epsChart', {
        labels,
        datasets: [{
            label: 'EPS',
            data: incomeStatement.map(item => item.eps),
            backgroundColor: incomeStatement.map(item =>
                item.eps >= 0 ? 'rgba(6, 182, 212, 0.8)' : 'rgba(239, 68, 68, 0.8)'
            ),
            borderColor: incomeStatement.map(item =>
                item.eps >= 0 ? 'rgba(6, 182, 212, 1)' : 'rgba(239, 68, 68, 1)'
            ),
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => `$${val.toFixed(2)}`);

    // Total Debt Chart
    const balanceLabels = balanceSheet.map(item => formatPeriodLabel(item.date, currentPeriod));
    charts.debt = createBarChart('debtChart', {
        labels: balanceLabels,
        datasets: [{
            label: 'Total Debt',
            data: balanceSheet.map(item => item.totalDebt),
            backgroundColor: 'rgba(239, 68, 68, 0.8)',
            borderColor: 'rgba(239, 68, 68, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, formatCurrency);

    // Debt to Equity Chart
    charts.debtEquity = createBarChart('debtEquityChart', {
        labels: ratios.map(item => formatPeriodLabel(item.date, currentPeriod)),
        datasets: [{
            label: 'D/E Ratio',
            data: ratios.map(item => item.debtEquityRatio || 0),
            backgroundColor: 'rgba(251, 146, 60, 0.8)',
            borderColor: 'rgba(251, 146, 60, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => val.toFixed(2));

    // Free Cash Flow Chart
    const cashFlowLabels = cashFlow.map(item => formatPeriodLabel(item.date, currentPeriod));
    charts.fcf = createBarChart('fcfChart', {
        labels: cashFlowLabels,
        datasets: [{
            label: 'Free Cash Flow',
            data: cashFlow.map(item => item.freeCashFlow),
            backgroundColor: cashFlow.map(item =>
                item.freeCashFlow >= 0 ? 'rgba(34, 197, 94, 0.8)' : 'rgba(239, 68, 68, 0.8)'
            ),
            borderColor: cashFlow.map(item =>
                item.freeCashFlow >= 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
            ),
            borderWidth: 1,
            borderRadius: 4
        }]
    }, formatCurrency);

    // Stock Buybacks Chart
    charts.buyback = createBarChart('buybackChart', {
        labels: cashFlowLabels,
        datasets: [{
            label: 'Stock Repurchases',
            data: cashFlow.map(item => Math.abs(item.commonStockRepurchased || 0)),
            backgroundColor: 'rgba(168, 85, 247, 0.8)',
            borderColor: 'rgba(168, 85, 247, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, formatCurrency);

    // ROE Chart
    charts.roe = createBarChart('roeChart', {
        labels: ratios.map(item => formatPeriodLabel(item.date, currentPeriod)),
        datasets: [{
            label: 'ROE %',
            data: ratios.map(item => (item.returnOnEquity || 0) * 100),
            backgroundColor: 'rgba(20, 184, 166, 0.8)',
            borderColor: 'rgba(20, 184, 166, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => `${val.toFixed(1)}%`);

    // ROA Chart
    charts.roa = createBarChart('roaChart', {
        labels: ratios.map(item => formatPeriodLabel(item.date, currentPeriod)),
        datasets: [{
            label: 'ROA %',
            data: ratios.map(item => (item.returnOnAssets || 0) * 100),
            backgroundColor: 'rgba(99, 102, 241, 0.8)',
            borderColor: 'rgba(99, 102, 241, 1)',
            borderWidth: 1,
            borderRadius: 4
        }]
    }, (val) => `${val.toFixed(1)}%`);
}

function createBarChart(canvasId, data, tooltipFormatter) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
        type: 'bar',
        data: data,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(26, 26, 58, 0.95)',
                    titleColor: '#ffffff',
                    bodyColor: '#a0a0c0',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8,
                    displayColors: false,
                    callbacks: {
                        label: function (context) {
                            const value = context.parsed.y;
                            return tooltipFormatter ? tooltipFormatter(value) : value;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        maxRotation: 45,
                        minRotation: 0,
                        font: {
                            size: 10
                        }
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)'
                    },
                    ticks: {
                        callback: function (value) {
                            if (Math.abs(value) >= 1e9) {
                                return `${(value / 1e9).toFixed(0)}B`;
                            }
                            if (Math.abs(value) >= 1e6) {
                                return `${(value / 1e6).toFixed(0)}M`;
                            }
                            if (Math.abs(value) >= 1e3) {
                                return `${(value / 1e3).toFixed(0)}K`;
                            }
                            return value;
                        },
                        font: {
                            size: 10
                        }
                    }
                }
            },
            animation: {
                duration: 750,
                easing: 'easeOutQuart'
            }
        }
    });
}

function updateLastUpdate() {
    const lastUpdate = document.getElementById('lastUpdate');
    if (lastUpdate) {
        lastUpdate.textContent = new Date().toLocaleString('he-IL');
    }
}
