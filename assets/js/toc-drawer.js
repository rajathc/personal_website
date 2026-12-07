// Table of Contents drawer functionality
(function() {
    const menuToggle = document.querySelector('.menu-toggle');
    const tocDrawer = document.getElementById('toc-drawer');
    const tocClose = document.querySelector('.toc-close');
    const tocOverlay = document.querySelector('.toc-overlay');

    if (!menuToggle || !tocDrawer) return; // Not on a post page

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Stable, human-readable ids for headings that don't have one,
    // so shared #fragment links survive heading reordering
    function slugify(text) {
        const slug = text.toLowerCase().trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-');
        return slug || 'section';
    }

    // Generate TOC from post content headings
    function generateTOC() {
        const postContent = document.querySelector('.post-content');
        if (!postContent) return;

        const headings = postContent.querySelectorAll('h2, h3');
        if (headings.length === 0) return;

        const tocNav = document.querySelector('.toc-nav');
        const ul = document.createElement('ul');
        let currentH2Li = null;
        let currentH3Ul = null;

        headings.forEach((heading) => {
            // Add ID to heading if it doesn't have one
            if (!heading.id) {
                const base = slugify(heading.textContent);
                let id = base;
                let n = 2;
                while (document.getElementById(id)) {
                    id = `${base}-${n++}`;
                }
                heading.id = id;
            }

            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = `#${heading.id}`;
            a.textContent = heading.textContent;
            a.addEventListener('click', function(e) {
                e.preventDefault();
                closeDrawer(false);
                heading.setAttribute('tabindex', '-1');
                heading.focus({ preventScroll: true });
                heading.scrollIntoView({ behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
                // Keep the section linkable: copyable URL, back button returns
                history.pushState(null, '', `#${heading.id}`);
            });

            li.appendChild(a);

            if (heading.tagName === 'H2') {
                // Add h2 to main list
                ul.appendChild(li);
                currentH2Li = li;
                currentH3Ul = null;
            } else if (heading.tagName === 'H3') {
                // Create nested list for h3 items if it doesn't exist
                if (!currentH3Ul) {
                    currentH3Ul = document.createElement('ul');
                    currentH3Ul.className = 'toc-h3-list';
                    if (currentH2Li) {
                        currentH2Li.appendChild(currentH3Ul);
                    } else {
                        // If no h2 parent, add to main list
                        ul.appendChild(li);
                        return;
                    }
                }
                currentH3Ul.appendChild(li);
            }
        });

        tocNav.appendChild(ul);
    }

    function openDrawer() {
        tocDrawer.classList.add('open');
        document.body.style.overflow = 'hidden';
        menuToggle.setAttribute('aria-expanded', 'true');
        // Switch icons
        const closedIcon = document.querySelector('.menu-closed-icon');
        const openIcon = document.querySelector('.menu-open-icon');
        if (closedIcon && openIcon) {
            closedIcon.style.display = 'none';
            openIcon.style.display = 'block';
        }
        // Move focus into the drawer
        if (tocClose) tocClose.focus();
    }

    function closeDrawer(restoreFocus = true) {
        tocDrawer.classList.remove('open');
        document.body.style.overflow = '';
        menuToggle.setAttribute('aria-expanded', 'false');
        // Switch icons back
        const closedIcon = document.querySelector('.menu-closed-icon');
        const openIcon = document.querySelector('.menu-open-icon');
        if (closedIcon && openIcon) {
            closedIcon.style.display = 'block';
            openIcon.style.display = 'none';
        }
        // Return focus to the toggle without scrolling back to it —
        // closing via a TOC link has just scrolled the page to the target heading
        if (restoreFocus) menuToggle.focus({ preventScroll: true });
    }

    // Event listeners
    menuToggle.addEventListener('click', openDrawer);
    tocClose.addEventListener('click', closeDrawer);
    tocOverlay.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
        if (!tocDrawer.classList.contains('open')) return;
        if (e.key === 'Escape') {
            closeDrawer();
            return;
        }
        // The drawer declares aria-modal, so keep Tab focus inside it.
        // Move focus ourselves on every Tab, not just at the two ends:
        // Safari's default Tab skips links and buttons and would jump
        // straight from the close button to the footer email field.
        if (e.key === 'Tab') {
            const focusables = Array.from(tocDrawer.querySelectorAll('button, a[href]'));
            if (!focusables.length) return;
            e.preventDefault();
            const i = focusables.indexOf(document.activeElement);
            const step = e.shiftKey ? -1 : 1;
            const next = i === -1
                ? (e.shiftKey ? focusables.length - 1 : 0)
                : (i + step + focusables.length) % focusables.length;
            focusables[next].focus();
        }
    });

    // Generate TOC on page load
    generateTOC();
})();

// Looping autoplay videos in post content: give each one native controls
// so it can be paused (WCAG 2.2.2), and with reduced motion on, hold them
// still until the reader presses play
(function() {
    const videos = document.querySelectorAll('.post-content video[autoplay]');
    if (!videos.length) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function holdStill() {
        if (!prefersReducedMotion.matches) return;
        videos.forEach((video) => {
            // Dropping the attribute stops a video that hasn't started yet;
            // pause() catches one that already has
            video.removeAttribute('autoplay');
            video.pause();
        });
    }

    videos.forEach((video) => {
        video.controls = true;
    });
    holdStill();
    prefersReducedMotion.addEventListener('change', holdStill);
})();

// Reading list ("What I read in <month>"): a long note keeps its later
// paragraphs in a div.reading-more. Wrap each one in a closed <details>, so
// the browser holds the state: it announces expanded/collapsed, skips the
// folded links, and opens the note itself when find-in-page or a #fragment
// lands inside. The feed and a page without JS never see this: they have the
// whole note. No CSS hides the text before this runs, on purpose: if this
// script fails, the note stays whole
(function() {
    const notes = document.querySelectorAll('.reading-list .reading-more');
    if (!notes.length) return;

    // Phosphor caret-down (bold)
    const CARET = '<svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">' +
        '<path d="M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z"/></svg>';

    notes.forEach((note) => {
        const fold = document.createElement('details');
        const summary = document.createElement('summary');
        const title = note.closest('li').querySelector('.reading-head strong');
        fold.className = 'reading-fold';
        summary.innerHTML = '<span></span><span class="visually-hidden"></span>' + CARET;
        const label = summary.firstChild;
        // Several reads can each have one, so the name says which
        if (title) label.nextSibling.textContent = ` about ${title.textContent.trim()}`;
        // A link straight to something inside the note finds it open
        fold.open = !!note.querySelector(':target');
        note.replaceWith(fold);
        fold.append(summary, note);

        const relabel = () => {
            label.textContent = fold.open ? 'Read less' : 'Read more';
        };
        relabel();
        // Fires however it changed: a click, a key, find-in-page, a #fragment
        fold.addEventListener('toggle', relabel);

        let last = 0;
        summary.addEventListener('click', (e) => {
            e.preventDefault();
            // The second click of a double click is not a second request
            // (350ms, as in the lightbox)
            if (e.timeStamp - last < 350) return;
            last = e.timeStamp;
            const was = summary.getBoundingClientRect();
            fold.open = !fold.open;
            relabel();
            if (fold.open) {
                // The control has gone to the foot of the note. For the same
                // 350ms the text now under the pointer ignores it, so a
                // double click cannot follow a link
                note.style.pointerEvents = 'none';
                setTimeout(() => { note.style.pointerEvents = ''; }, 350);
            } else if (was.bottom > 0 && was.top < window.innerHeight) {
                // Closing took away the text above the control. Scroll up by
                // as much, so the control stays under the pointer and the
                // reader isn't dropped further down the page
                window.scrollBy({ top: summary.getBoundingClientRect().top - was.top, behavior: 'instant' });
            } else {
                // Closed from the keyboard with the control out of sight
                summary.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }
        });
    });
})();
