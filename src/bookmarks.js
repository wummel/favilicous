/**
 * The #bookmarks container element.
 * @type {Element}
 * @private
 */
let bookmarksEl = null;

/**
 * Bookmark folder elements, indexed by bookmark folder ID.
 * `isRoot` is true for folders displayed at top level, i.e. direct children
 * of a root bookmark folder.
 * @type {Map<string, {div: Element, ul: Element, title: Element, isRoot: boolean}>}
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
    // note: unsupported in Firefox
    // browser.bookmarks.onChildrenReordered.addListener(displayBookmarks);
    browser.bookmarks.onCreated.addListener(displayBookmarks);
    // note: unsupported in Firefox
    // browser.bookmarks.onImportEnded.addListener(displayBookmarks);
    browser.bookmarks.onMoved.addListener(displayBookmarks);
    browser.bookmarks.onRemoved.addListener(displayBookmarks);
    displayBookmarks();
}


/**
 * Log errors to console.
 * @param {...*} args values to log
 * @private
 */
function logError(...args) {
    console.error('Favilicous error:', ...args);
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
}


/**
 * Parse a bookmark URL if it is allowed to be displayed.
 * Only URLs with an http: or https: protocol are allowed; javascript:, data:
 * and other schemes are rejected.
 * @param {string} url the URL to parse
 * @return {URL|null} parsed URL, or null if the URL is malformed or disallowed
 * @private
 */
function parseWebUrl(url) {
    let urlObject;
    try {
        urlObject = new URL(url);
    } catch {
        return null;
    }
    if (urlObject.protocol !== 'http:' && urlObject.protocol !== 'https:') {
        return null;
    }
    return urlObject;
}


/**
 * Check if given URL should be displayed.
 * Only http: and https: URLs are displayed.
 * @param {string} url the URL to check
 * @return {boolean} true if URL is to be displayed, else false
 * @private
 */
function isDisplayableLink(url) {
    return parseWebUrl(url) !== null;
}


/**
 * Build the grid-item div for a bookmark folder.
 * @param {BookmarkTreeNode} bookmark the bookmark folder node
 * @param {boolean} isRoot true if the folder is displayed at top level
 * @return {{div: Element, ul: Element, title: Element, isRoot: boolean}}
 * @private
 */
function createFolderEls(bookmark, isRoot) {
    const div = el('div', {'class': 'grid-item'});
    const title = el('button', {
        'type': 'button',
        'class': 'group_title',
        'title': getBookmarkTitle(bookmark),
        'text': getBookmarkTitle(bookmark)
    });
    const ul = el('ul');
    div.append(title, ul);
    const els = {div, ul, title, isRoot};
    folderEls.set(bookmark.id, els);
    bookmarksEl.append(div);
    return els;
}


/**
 * Return the type of a bookmark node.
 * Older data may omit the type of a bookmark; infer it from the URL.
 * @param {BookmarkTreeNode} node the bookmark node
 * @return {string} 'bookmark', 'folder', 'separator' or the raw type
 * @private
 */
function getNodeType(node) {
    if (node.type === undefined && node.url !== undefined) {
        return 'bookmark';
    }
    return node.type;
}


/**
 * Render a child node inside a folder's ul.
 * @param {BookmarkTreeNode} child the child node
 * @param {Element} ul the folder list element
 * @param {string} folderId the id of the folder being displayed
 * @private
 */
function appendChild(child, ul, folderId) {
    switch (getNodeType(child)) {
    case 'bookmark':
        if (isDisplayableLink(child.url)) {
            ul.append(getLinkEl(child));
        }
        break;
    case 'folder':
        ul.append(getSubfolderEl(child, folderId));
        break;
    case 'separator':
        ul.append(el('li', {}, el('hr')));
        break;
    default:
        logError('unknown bookmark type in folder: ' + child.type);
    }
}


/**
 * Fill a folder's ul with its children.
 * @param {Array<BookmarkTreeNode>} children the folder children
 * @param {Element} ul folder list element
 * @param {string} folderId the id of the folder being displayed
 * @private
 */
function fillFolder(children, ul, folderId) {
    children.forEach(child => appendChild(child, ul, folderId));
}


/**
 * Build and display a folder from a bookmark node.
 * @param {BookmarkTreeNode} bookmark the bookmark folder node
 * @param {boolean} isRoot true if the folder is displayed at top level
 * @return {{div: Element, ul: Element, title: Element, isRoot: boolean}|null}
 *     folder elements, or null if the folder has no children
 * @private
 */
function renderFolder(bookmark, isRoot) {
    if (!bookmark.children) return null;
    const els = createFolderEls(bookmark, isRoot);
    fillFolder(bookmark.children, els.ul, bookmark.id);
    return els;
}


/**
 * Display bookmarks from root folder.
 * Root folders (eg. the 'Bookmark Bar' and 'Other Bookmarks') are immediate
 * children of the root bookmark. A root folder is shown only if it has
 * displayable links; nested folders are always shown.
 * @param {BookmarkTreeNode} bookmark the bookmark folder node
 * @private
 */
function handleRootFolder(bookmark) {
    if (!bookmark.children) return;
    const hasLinks = bookmark.children.some(function(child) {
        return getNodeType(child) === 'bookmark' && isDisplayableLink(child.url);
    });
    if (hasLinks) {
        renderFolder(bookmark, true);
        return;
    }
    bookmark.children.forEach(function(child) {
        if (getNodeType(child) === 'folder') {
            renderFolder(child, false);
        }
    });
}


/**
 * Replace div contents with children of a certain folder.
 * @param {string} folderId the id of the folder being displayed
 * @param {BookmarkTreeNode} folder the folder node
 * @param {Array<BookmarkTreeNode>} children list of folder children nodes
 * @private
 */
function replaceFolderChildren(folderId, folder, children) {
    const els = folderEls.get(folderId);
    if (!els) {
        logError('unknown bookmark folder element: ' + folderId);
        return;
    }
    els.title.textContent = getBookmarkTitle(folder);
    els.ul.replaceChildren();
    fillFolder(children, els.ul, folderId);
    if (!els.isRoot) {
        // if it is not a direct child of a root folder add button to go back
        const back = el('button', {
            'type': 'button',
            'class': 'group_back',
            'text': '<< Back'
        });
        back.addEventListener('click', function() {
            changeFolder(folderId, folder.parentId);
        });
        els.ul.append(el('li', {}, back));
    }
    els.div.hidden = false;
}


/**
 * Replace div contents with bookmarks of given folder ID.
 * @param {string} displayFolderId id of the folder being displayed
 * @param {string} folderId id of bookmark folder node to show
 * @private
 */
async function changeFolder(displayFolderId, folderId) {
    try {
        const [folder, children] = await Promise.all([
            browser.bookmarks.get(folderId).then(result => result[0]),
            browser.bookmarks.getChildren(folderId)
        ]);
        replaceFolderChildren(displayFolderId, folder, children);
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
    let s = bookmark.title?.trim();
    if (!s) {
        // use URL name without scheme if there is no title
        s = bookmark.url ? removeScheme(bookmark.url) : '';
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
        'title': getBookmarkTitle(bookmark),
        'rel': 'noreferrer'
    }, getFavicon(bookmark.url), el('span', {'text': getBookmarkTitle(bookmark)}));
    return el('li', {}, a);
}


/**
 * Get element for bookmark subfolder.
 * @param {BookmarkTreeNode} folder The bookmark folder node
 * @param {string} folderId the id of the folder being displayed
 * @return {Element}
 * @private
 */
function getSubfolderEl(folder, folderId) {
    const button = el('button', {
        'type': 'button',
        'title': getBookmarkTitle(folder)
    }, getFavicon(folder.url), el('span', {}, el('b', {'text': getBookmarkTitle(folder)})));
    button.addEventListener('click', function() {
        changeFolder(folderId, folder.id);
    });
    return el('li', {}, button);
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
 * @param {string} url The bookmark URL.
 * @return {string}
 * @private
 */
function getFaviconSrc(url) {
    if (url === undefined || url === '') {
        // per default return a folder icon
        return 'images/folder.png';
    }
    const urlObject = parseWebUrl(url);
    if (urlObject === null) {
        // malformed or non-web bookmark URL
        return 'images/bookmark.png';
    }
    const hostname = urlObject.hostname;
    if (hostname === 'localhost' ||
        hostname.endsWith('.localhost') ||
        /^[0-9]+(\.[0-9]+){3}$/.test(hostname) ||
        hostname.startsWith('[') ||
        hostname.endsWith('.onion') ||
        !window.navigator.onLine) {
        // use plain bookmark icon
        return 'images/bookmark.png';
    }
    // use unofficial(?) favicon cache from duckduckgo
    return 'https://icons.duckduckgo.com/ip3/' + hostname + '.ico';
}


/**
 * Remove scheme from URL
 * http://www.example.com/bla --> www.example.com/bla
 * @param {string} url The bookmark URL.
 * @return {string}
 * @private
 */
function removeScheme(url) {
    return url.replace(/^[a-z][a-z0-9+.-]*:(\/\/)?/i, '');
}


/**
 * Initialize bookmarks on page load.
 */
function init() {
    bookmarksEl = document.getElementById('bookmarks');
    initBookmarks();
}

document.addEventListener('DOMContentLoaded', init);
