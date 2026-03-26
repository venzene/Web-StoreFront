/**
 * Mobile Navigation Handler
 * Handles hamburger menu toggle, backdrop, and close functionality
 */
(function() {
  'use strict';

  // DOM Elements
  const hamburgerBtn = document.getElementById('hamburger-btn');
  const closeMenuBtn = document.getElementById('close-menu-btn');
  const mobileNav = document.querySelector('.mobile-nav');
  const backdrop = document.querySelector('.backdrop');

  // Guard clause - exit if elements don't exist (e.g., on desktop-only pages)
  if (!hamburgerBtn || !mobileNav || !backdrop) {
    return;
  }

  /**
   * Open the mobile navigation menu
   */
  function openMenu() {
    mobileNav.classList.add('open');
    mobileNav.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('visible');
    hamburgerBtn.classList.add('active');
    hamburgerBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden'; // Prevent background scroll
  }

  /**
   * Close the mobile navigation menu
   */
  function closeMenu() {
    mobileNav.classList.remove('open');
    mobileNav.setAttribute('aria-hidden', 'true');
    backdrop.classList.remove('visible');
    hamburgerBtn.classList.remove('active');
    hamburgerBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = ''; // Restore scroll
  }

  /**
   * Toggle menu state
   */
  function toggleMenu() {
    if (mobileNav.classList.contains('open')) {
      closeMenu();
    } else {
      openMenu();
    }
  }

  // Event Listeners
  hamburgerBtn.addEventListener('click', toggleMenu);
  
  if (closeMenuBtn) {
    closeMenuBtn.addEventListener('click', closeMenu);
  }
  
  backdrop.addEventListener('click', closeMenu);

  // Close menu on Escape key
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && mobileNav.classList.contains('open')) {
      closeMenu();
    }
  });

  // Close menu when window is resized to desktop size
  let resizeTimer;
  window.addEventListener('resize', function() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function() {
      if (window.innerWidth >= 768 && mobileNav.classList.contains('open')) {
        closeMenu();
      }
    }, 100);
  });

  // Handle swipe to close (touch devices)
  let touchStartX = 0;
  let touchEndX = 0;

  mobileNav.addEventListener('touchstart', function(e) {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });

  mobileNav.addEventListener('touchend', function(e) {
    touchEndX = e.changedTouches[0].screenX;
    handleSwipe();
  }, { passive: true });

  function handleSwipe() {
    const swipeDistance = touchStartX - touchEndX;
    // Swipe left to close (minimum 50px swipe)
    if (swipeDistance > 50) {
      closeMenu();
    }
  }

})();
