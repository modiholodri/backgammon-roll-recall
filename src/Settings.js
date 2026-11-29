// load the settings once the DOM is ready
document.addEventListener('DOMContentLoaded', loadSettings);

// Save settings to localStorage before the page is unloaded
window.addEventListener('beforeunload', saveSettings);

// load the toggle settings of a specific toggle element
function loadToggleSetting(elementName, defaultState = 'expanded') {
    const toggleState = localStorage.getItem(elementName + 'State') || defaultState;
    const element = document.getElementById(elementName);
    toggleState === 'expanded' ? element.classList.add('show') : element.classList.remove('show');
}

function loadCheckedSetting(elementName, defaultValue) {
    const element = document.getElementById(elementName);
    if (!element) return;
    const checked = localStorage.getItem(elementName) || defaultValue;
    element.checked = checked === 'true';
}

function loadValueSetting(elementName, defaultValue) {
    const element = document.getElementById(elementName);
    if (!element) return;
    element.value = localStorage.getItem(elementName) || defaultValue;
}

// save the settings of a toggle element to localStorage
function saveToggleSetting(elementName) {
    const element = document.getElementById(elementName);
    if (!element) return;
    const matchReportFormCollapsed = element.classList.contains('show') ? 'expanded' : 'collapsed';
    localStorage.setItem(elementName + 'State', matchReportFormCollapsed);
}

// save the value of a specific element to localStorage
function saveValueSetting(elementName) {
    const element = document.getElementById(elementName);
    if (!element) return;
    const elementValue = element.value;
    localStorage.setItem(elementName, elementValue);
}

// save the value of a specific element to localStorage
function saveCheckedSetting(elementName) {
    const element = document.getElementById(elementName);
    if (!element) return;
    const checked = element.checked;
    localStorage.setItem(elementName, checked);
}

// Load settings from localStorage
function loadSettings() {
    // Theme Selection
    loadValueSetting('themeSelection', 'system-theme');
    loadValueSetting('challengeOrder', 'level');
    loadCheckedSetting('showStatisticDetails', 'true');
    showStatisticDetails = document.getElementById('showStatisticDetails').checked;
    const boardThemeSelection = localStorage.getItem('boardThemeSelection');
    if (boardThemeSelection === 'felt' || boardThemeSelection === 'classic') {
        localStorage.setItem('boardThemeSelection', 'moss');
    }
    loadValueSetting('boardThemeSelection', 'moss');
    loadValueSetting('heatMapTypeSelection', 'missedChecker');
    loadValueSetting('acceptedLostEquity', '0.011');
    loadValueSetting('doubtfulLostEquity', '0.030');
    loadValueSetting('prettyBadLostEquity', '0.060');
    loadValueSetting('veryBadLostEquity', '0.120');
    themeSelectionChanged();
    setBoardTheme(document.getElementById('boardThemeSelection').value);
    if (typeof setHeatMapType === 'function') {
        setHeatMapType(document.getElementById('heatMapTypeSelection').value);
    }
}

// Save settings to localStorage
function saveSettings() {
    // Settings
    saveValueSetting('themeSelection'); 
    saveValueSetting('challengeOrder');
    saveCheckedSetting('showStatisticDetails');
    saveValueSetting('boardThemeSelection');
    saveValueSetting('heatMapTypeSelection');
    saveValueSetting('acceptedLostEquity'); 
    saveValueSetting('doubtfulLostEquity'); 
    saveValueSetting('prettyBadLostEquity'); 
    saveValueSetting('veryBadLostEquity'); 
}