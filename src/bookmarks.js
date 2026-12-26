/* global initI18nHtml */

/**
 * The #bookmarks container element.
 * @type {Element}
 * @private
 */
let bookmarksEl = null;

/**
 * Bookmark folder elements, indexed by bookmark folder ID.
 * @type {Map<string, {div: Element, ul: Element, title: Element}>}
 * @private
 */
const folderEls = new Map();


/**
 * Create an HTML element with attributes and children.
 * @param {string} tag tag name
 * @param {Object<string, string>} attrs attributes
 * @param {...(Node|string)} children child nodes and text
 * @return {Element}
 * @private
 */
function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (key === 'text') {
            node.textContent = value;
        } else if (key === 'class') {
            node.className = value;
        } else {
            node.setAttribute(key, value);
        }
    }
    node.append(...children);
    return node;
}


/**
 * Register bookmark change listeners and display bookmarks.
 * @public
 */
function initBookmarks() {
    browser.bookmarks.onChanged.addListener(displayBookmarks);
    // XXX unsupported in Firefox
    //browser.bookmarks.onChildrenReordered.addListener(displayBookmarks);
    browser.bookmarks.onCreated.addListener(displayBookmarks);
    // XXX unsupported in Firefox
    //browser.bookmarks.onImportEnded.addListener(displayBookmarks);
    browser.bookmarks.onMoved.addListener(displayBookmarks);
    browser.bookmarks.onRemoved.addListener(displayBookmarks);
    displayBookmarks();
}


/**
 * Log errors to console.
 * @param {string} msg error message
 * @private
 */
function logError(msg) {
    console.error('Favilicous error: ' + msg);
}


/**
 * Display the bookmark folders and links.
 * Needs the "bookmarks" permission.
 * @private
 */
async function displayBookmarks() {
    try {
        const tree = await browser.bookmarks.getTree();
        handleRoot(tree);
    } catch (error) {
        logError(error);
    }
}


/**
 * Display bookmarks from root node.
 * @param {Array<BookmarkTreeNode>} tree Array with root bookmark folder
 * @private
 */
function handleRoot(tree) {
    folderEls.clear();
    bookmarksEl.replaceChildren();
    tree.forEach(function(root) {
        if (root.children) {
            root.children.forEach(function(child) {
                // Several folders, eg. the 'Bookmark Bar' and 'Other Bookmarks' are immediate
                // children of the root bookmark.
                handleRootFolder(child);
            });
        }
    });
    browser.storage.session.set({bookmarkFolders: [...folderEls.keys()]})
        .catch(logError);
}


/**
 * Check if given URL should be ignored.
 * Ignored URLs are place: and data: URLs.
 * @param {string} url the URL to check
 * @return {boolean} true if URL is to be ignored, else false
 * @private
 */
function ignoreLink(url) {
    return (url.lastIndexOf('place:', 0) === 0 ||
            url.lastIndexOf('data:', 0) === 0);
}


/**
 * Build the grid-item div for a bookmark folder.
 * @param {BookmarkTreeNode} bookmark the bookmark folder node
 * @return {{div: Element, ul: Element, title: Element}}
 * @private
 */
function createFolderEls(bookmark) {
    const div = el('div', {'class': 'grid-item'});
    const title = el('a', {
        'class': 'group_title',
        'href': '#',
        'title': bookmark.title,
        'text': getBookmarkTitle(bookmark)
    });
    const ul = el('ul');
    div.append(title, ul);
    const els = {div, ul, title};
    folderEls.set(bookmark.id, els);
    bookmarksEl.append(div);
    return els;
}


/**
 * Display bookmarks from root folder.
 * @param {BookmarkTreeNode} bookmark the bookmark folder node
 * @private
 */
function handleRootFolder(bookmark) {
    if (!bookmark.children) return;
    let folderElsEntry = null;
    bookmark.children.forEach(function(child) {
        if (child.type === 'bookmark' ||
            (child.type === undefined && child.url !== undefined)) {
            // it is a link
            if (!ignoreLink(child.url)) {
                if (!folderElsEntry) {
                    folderElsEntry = createFolderEls(bookmark);
                }
                folderElsEntry.ul.append(getLinkEl(child));
            }
        } else if (child.type === 'folder') {
            // it is a folder
            handleFolder(child);
        } else if (child.type === 'separator') {
            // ignore
        } else {
            logError('unknown bookmark type in root folder: ' + child.type);
        }
    });
}


/**
 * Callback function for subfolders.
 * @param {BookmarkTreeNode} bookmark the bookmark folder node
 * @private
 */
function handleFolder(bookmark) {
    if (!bookmark.children) return;
    const els = createFolderEls(bookmark);
    fillFolder(bookmark.children, els, bookmark.id);
}


/**
 * Fill a folder's ul with its children.
 * @param {Array<BookmarkTreeNode>} children the folder children
 * @param {{div: Element, ul: Element, title: Element}} els folder elements
 * @param {string} divId the id of the folder div
 * @private
 */
function fillFolder(children, els, divId) {
    children.forEach(function(child) {
        if (child.type === 'bookmark') {
            if (!ignoreLink(child.url)) {
                // add link to list
                els.ul.append(getLinkEl(child));
            }
        } else if (child.type === 'folder') {
            // add folder link
            els.ul.append(getSubfolderEl(child, divId));
        } else if (child.type === 'separator') {
            // add separator
            els.ul.append(el('li', {}, el('hr')));
        } else {
            logError('unknown bookmark type in folder: ' + child.type);
        }
    });
}


/**
 * Replace div contents with children of a certain folder.
 * @param {string} divId the id of the folder div
 * @param {BookmarkTreeNode} folder the folder node
 * @param {Array<BookmarkTreeNode>} children list of folder children nodes
 * @param {Array<string>} bookmarkFolders IDs of folders displayed at top level
 * @private
 */
function replaceFolderChildren(divId, folder, children, bookmarkFolders) {
    const els = folderEls.get(divId);
    els.title.textContent = getBookmarkTitle(folder);
    els.ul.replaceChildren();
    fillFolder(children, els, divId);
    if (!bookmarkFolders.includes(folder.id)) {
        // if it is not a direct child of a root folder add link to go back
        const back = el('a', {
            'class': 'group_back',
            'href': '#',
            'text': '<< Back'
        });
        back.addEventListener('click', function(e) {
            e.preventDefault();
            changeFolder(divId, folder.parentId);
        });
        els.ul.append(el('li', {}, back));
    }
    els.div.hidden = false;
}


/**
 * Replace div contents with bookmarks of given folder ID.
 * @param {string} divId id of <div> element
 * @param {string} folderId id of bookmark folder node
 * @private
 */
async function changeFolder(divId, folderId) {
    try {
        const [folder, children, bookmarkFolders] = await Promise.all([
            browser.bookmarks.get(folderId).then(result => result[0]),
            browser.bookmarks.getChildren(folderId),
            getBookmarkFolders()
        ]);
        replaceFolderChildren(divId, folder, children, bookmarkFolders);
    } catch (error) {
        logError(error);
    }
}


/**
 * Get display title of bookmark node.
 * @param {BookmarkTreeNode} bookmark The bookmark node
 * @return {string}
 * @private
 */
function getBookmarkTitle(bookmark) {
    let s = bookmark.title;
    if (s.length < 1) {
        // use URL name without scheme if there is no title
        s = removeScheme(bookmark.url);
    }
    return s;
}


/**
 * Get element for bookmark link.
 * @param {BookmarkTreeNode} bookmark The bookmark node
 * @return {Element}
 * @private
 */
function getLinkEl(bookmark) {
    const a = el('a', {
        'href': bookmark.url,
        'title': bookmark.title
    }, getFavicon(bookmark.url), getBookmarkTitle(bookmark));
    return el('li', {}, a);
}


/**
 * Get element for bookmark subfolder.
 * @param {BookmarkTreeNode} folder The bookmark folder node
 * @param {string} divId the id of the folder div
 * @return {Element}
 * @private
 */
function getSubfolderEl(folder, divId) {
    const a = el('a', {
        'href': '#',
        'title': folder.title
    }, getFavicon(folder.url), el('b', {'text': getBookmarkTitle(folder)}));
    a.addEventListener('click', function(e) {
        e.preventDefault();
        changeFolder(divId, folder.id);
    });
    return el('li', {}, a);
}


/**
 * Get element for favicon image.
 * @param {string} url The favicon URL.
 * @return {Element}
 * @private
 */
function getFavicon(url) {
    return el('img', {
        'class': 'favicon',
        'src': getFaviconSrc(url),
        'width': '16',
        'height': '16'
    });
}


/**
 * Get URL to favicon image or folder image.
 * Needs the "chrome://favicon/" permission.
 * @param {string} url The bookmark URL.
 * @return {string}
 * @private
 */
function getFaviconSrc(url) {
    if (url !== undefined && url !== '') {
        const ipv4_address_regex = /^([0-9]+\.){3}[0-9]+$/;
        const onion_address_regex = /\.onion$/;
        // use favicon url chrome://favicon/$url
        // XXX favicon cache is not supported in Firefox
        // https://bugzilla.mozilla.org/show_bug.cgi?id=1315616
        //return 'chrome://favicon/' + url;
        const urlObject = new URL(url);
        if (!urlObject.protocol.startsWith('http') ||
            urlObject.hostname === 'localhost' ||
            urlObject.hostname.match(ipv4_address_regex) ||
            urlObject.hostname.match(onion_address_regex) ||
            !window.navigator.onLine) {
            // use plain bookmark icon
            return 'images/bookmark.png';
        }
        // use unofficial(?) favicon cache from duckduckgo
        return 'https://icons.duckduckgo.com/ip3/' + urlObject.host + '.ico';
    }
    // per default return a folder icon
    return 'images/folder.png';
}


/**
 * Remove scheme from URL
 * http://www.example.com/bla --> www.example.com/bla
 * @param {string} url The bookmark URL.
 * @return {string}
 * @private
 */
function removeScheme(url) {
    if (url.indexOf(':') !== -1)
        url = url.substring(0, url.indexOf(':'));
    // remove leading '//'
    url = url.replace(/^\/\//, '');
    return url;
}


/**
 * Get stored bookmark folders.
 * @return {Promise<Array<string>>}
 * @private
 */
async function getBookmarkFolders() {
    const {bookmarkFolders = []} = await browser.storage.session.get('bookmarkFolders');
    return bookmarkFolders;
}


/**
 * Initialize bookmarks on page load.
 */
async function init() {
    bookmarksEl = document.getElementById('bookmarks');
    await browser.storage.session.clear();
    initBookmarks();
}

document.addEventListener('DOMContentLoaded', function() {
    initI18nHtml();
    init().catch(logError);
});
