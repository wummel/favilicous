/* global initI18nHtml */

/**
 * The background page.
 * @private
 */
let bgPage = null;

/**
 * Bookmark folder elements, indexed by bookmark folder ID.
 * @type {Map<string, {div: Element, ul: Element, title: Element}>}
 * @private
 */
const folderEls = new Map();

/**
 * The #bookmarks container element.
 * @type {Element}
 * @private
 */
let bookmarksEl = null;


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
 * Get stored bookmark folders.
 * @return {Object<string, number>}
 * @private
 */
function getBookmarkFolders() {
    return bgPage.bookmarkFolders;
}


/**
 * Register bookmark change listeners and display bookmarks.
 * @public
 */
function initBookmarks() {
    if (!bgPage.bookmarksInitialized) {
        bgPage.bookmarksInitialized = true;
        browser.bookmarks.onChanged.addListener(clearCache);
        // XXX unsupported in Firefox
        //browser.bookmarks.onChildrenReordered.addListener(clearCache);
        browser.bookmarks.onCreated.addListener(clearCache);
        // XXX unsupported in Firefox
        //browser.bookmarks.onImportEnded.addListener(clearCache);
        browser.bookmarks.onMoved.addListener(clearCache);
        browser.bookmarks.onRemoved.addListener(clearCache);
    }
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
function displayBookmarks() {
    browser.bookmarks.getTree().then(handleRoot, logError);
}


/**
 * Clear cached html and bookmark folders and redisplay bookmarks.
 * Called when bookmark data changes.
 * @private
 */
function clearCache() {
    window.location.reload(true);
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
    fillBookmarkFolders(tree);
}


/**
 * Fill global bookmarkFolders variable.
 * @param {Array<BookmarkTreeNode>} tree Array with root bookmark folder
 * @private
 */
function fillBookmarkFolders(tree) {
    const bookmarkFolders = getBookmarkFolders();
    tree.forEach(function(root) {
        if (root.children) {
            root.children.forEach(function(child) {
                bookmarkFolders[child.id] = 1;
                if (child.children) {
                    child.children.forEach(function(entry) {
                        if (entry.url === undefined)
                            bookmarkFolders[entry.id] = 1;
                    });
                }
            });
        }
    });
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
 * @private
 */
function replaceFolderChildren(divId, folder, children) {
    const els = folderEls.get(divId);
    els.title.textContent = getBookmarkTitle(folder);
    els.ul.replaceChildren();
    fillFolder(children, els, divId);
    if (!(folder.id in getBookmarkFolders())) {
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
function changeFolder(divId, folderId) {
    console.log('div=' + divId + ' folder=' + folderId);
    const els = folderEls.get(divId);
    if (els) els.div.hidden = true;
    browser.bookmarks.get(folderId).then(
        function(result) {
            const folder = result[0];
            browser.bookmarks.getChildren(folderId).then(
                function(children) {
                    replaceFolderChildren(divId, folder, children);
                },
                logError);
        },
        logError);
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
 * Initialize bookmarks on page load.
 */
document.addEventListener('DOMContentLoaded', function() {
    initI18nHtml();
    bookmarksEl = document.getElementById('bookmarks');
    bgPage = browser.extension.getBackgroundPage();
    if (bgPage) {
        document.getElementById('bgPageNotReady').hidden = true;
        initBookmarks();
    } else {
        // since the background.html takes a while to start, and
        // getBackgroundPage() returns null before that, try again after
        // a short wait time.
        window.setTimeout(function() {
            window.location.reload(true);
        }, 250);
    }
});
