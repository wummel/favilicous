/**
 * Map HTML ids to messages.
 * @type {Object<string,(string|null)>}
 */
var HTML_MESSAGES = {
    ChromeNotReady: null
};

/**
 * Replace HTML elements with classes of the form __MSG_*__ with the
 * appropriate i18n message.
 * @public
 */
function initI18nHtml() { // eslint-disable-line no-unused-vars
    for (const key in HTML_MESSAGES) {
        let value = HTML_MESSAGES[key];
        if (value === null) value = key;
        const className = '__MSG_' + key + '__';
        document.querySelectorAll('.' + className).forEach(function(elem) {
            elem.textContent = chrome.i18n.getMessage(value);
            elem.classList.remove(className);
        });
    }
}
