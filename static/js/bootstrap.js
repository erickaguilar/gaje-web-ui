/* =============================================================================
   🧬 GAJE — static/js/bootstrap.js
   Inicialización temprana de tema visual.
   ============================================================================= */

(function() {
    const theme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', theme);
})();
