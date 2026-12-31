/* =============================================================================
   🧬 GAJE — static/js/chat/sidebar.js
   Controlador de Barra Lateral / Cajón Móvil de Historial de Conversaciones.
   Soporta búsqueda en vivo, renombrado de títulos, exportación individual y
   agrupación cronológica bajo el sistema Tri-Theme.
   ============================================================================= */

window.ChatSidebarController = {
    isLoaded: false,
    activeSessionId: 'default',
    searchQuery: '',
    editingSessionId: null,
    gmemExpanded: false,
    gmemSource: 'local',

    async init() {
        const drawer = document.getElementById('chat-sidebar-drawer');
        if (!drawer) return;

        // Cargar template parcial si está vacío
        if (!this.isLoaded) {
            await this.loadPartial();
        }

        this.bindEvents();
        await this.renderSessions();
    },

    async loadPartial() {
        const drawer = document.getElementById('chat-sidebar-drawer');
        if (!drawer) return;
        try {
            const url = window.GAJE_CONFIG ? window.GAJE_CONFIG.assetUrl('static/partials/sidebar.html') : 'static/partials/sidebar.html?v=1.7.4';
            const res = await fetch(url);
            if (res.ok) {
                drawer.innerHTML = await res.text();
                this.isLoaded = true;
            }
        } catch (e) {
            console.warn('[Sidebar] No se pudo cargar partial sidebar.html:', e);
        }
    },

    bindEvents() {
        const backdrop = document.getElementById('sidebar-backdrop');
        const closeBtn = document.getElementById('sidebar-close-btn');
        const newChatBtn = document.getElementById('sidebar-new-chat-btn');
        const clearBtn = document.getElementById('sidebar-clear-btn');
        const exportBtn = document.getElementById('sidebar-export-btn');
        const searchInput = document.getElementById('sidebar-search-input');
        const searchClear = document.getElementById('sidebar-search-clear-btn');

        if (backdrop) {
            backdrop.addEventListener('click', () => this.close());
        }

        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.close());
        }

        if (newChatBtn) {
            newChatBtn.addEventListener('click', () => this.newSession());
        }

        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchQuery = (e.target.value || '').toLowerCase().trim();
                if (searchClear) {
                    searchClear.style.display = this.searchQuery ? 'inline-flex' : 'none';
                }
                this.renderSessions();
            });
            searchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    this.clearSearch();
                }
            });
        }

        if (searchClear) {
            searchClear.addEventListener('click', () => this.clearSearch());
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', async () => {
                if (clearBtn.dataset.confirmArmed !== 'true') {
                    this.armInlineConfirm(clearBtn, '¿Seguro?');
                    return;
                }
                this.disarmInlineConfirm(clearBtn);
                if (window.ChatStorage) window.ChatStorage.clearHistory();
                const chatWindow = document.getElementById('chat-window');
                if (chatWindow) chatWindow.innerHTML = '';
                window.ChatComposerController?.showStarters();
                this.activeSessionId = 'default';
                if (window.ChatState) window.ChatState.currentSessionId = 'default';
                await this.renderSessions();
                this.close();
                window.ChatUtils?.showToast('Historial completo eliminado.', 'info', 3000);
            });
        }

        if (exportBtn) {
            exportBtn.addEventListener('click', async () => {
                if (!window.GajeDB) return;
                const msgs = await window.GajeDB.getAllMessages();
                const sessions = await window.GajeDB.getAllSessions();
                const payload = {
                    exportedAt: new Date().toISOString(),
                    totalSessions: sessions.length,
                    totalMessages: msgs.length,
                    sessions: sessions,
                    messages: msgs
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `gaje_backup_conversaciones_${Date.now()}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                window.ChatUtils?.showToast('Copia de seguridad descargada en JSON.', 'success', 3000);
            });
        }

        // Atajo teclado Escape para cerrar Drawer si está abierto
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const drawer = document.getElementById('chat-sidebar-drawer');
                if (drawer && drawer.classList.contains('open')) {
                    this.close();
                }
            }
        });

        // Mini-panel de Memoria .gmem
        const gmemToggle = document.getElementById('sidebar-gmem-toggle');
        const gmemAddBtn = document.getElementById('sidebar-gmem-add-btn');
        const gmemInput = document.getElementById('sidebar-gmem-input');
        const gmemConsolidateBtn = document.getElementById('sidebar-gmem-consolidate-btn');

        if (gmemToggle) {
            gmemToggle.addEventListener('click', () => {
                this.gmemExpanded = !this.gmemExpanded;
                const body = document.getElementById('sidebar-gmem-body');
                gmemToggle.setAttribute('aria-expanded', String(this.gmemExpanded));
                if (body) {
                    if (this.gmemExpanded) {
                        body.removeAttribute('hidden');
                        this.loadMemoryPanel();
                    } else {
                        body.setAttribute('hidden', '');
                    }
                }
            });
        }

        if (gmemAddBtn) {
            gmemAddBtn.addEventListener('click', () => this.addMemoryFact());
        }

        if (gmemInput) {
            gmemInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.addMemoryFact();
                }
            });
        }

        if (gmemConsolidateBtn) {
            gmemConsolidateBtn.addEventListener('click', () => this.consolidateMemory());
        }

        // Gestos táctiles Swipe para abrir/cerrar el Drawer (Fase 4 #10)
        this.initTouchGestures();
    },

    initTouchGestures() {
        if (this._touchGesturesBound) return;
        this._touchGesturesBound = true;

        let startX = 0;
        let startY = 0;
        let tracking = false;
        let wasOpen = false;

        document.addEventListener('touchstart', (e) => {
            if (!e.touches || e.touches.length !== 1) return;
            const t = e.touches[0];
            const drawer = document.getElementById('chat-sidebar-drawer');
            if (!drawer) return;
            wasOpen = drawer.classList.contains('open');
            if (wasOpen || t.clientX <= 28) {
                startX = t.clientX;
                startY = t.clientY;
                tracking = true;
            }
        }, { passive: true });

        document.addEventListener('touchend', (e) => {
            if (!tracking || !e.changedTouches || e.changedTouches.length === 0) return;
            tracking = false;
            const t = e.changedTouches[0];
            const dx = t.clientX - startX;
            const dy = Math.abs(t.clientY - startY);
            if (dy > 42) return;

            if (!wasOpen && dx >= 55) {
                this.open();
            } else if (wasOpen && dx <= -55) {
                this.close();
            }
        }, { passive: true });
    },

    clearSearch() {
        const searchInput = document.getElementById('sidebar-search-input');
        const searchClear = document.getElementById('sidebar-search-clear-btn');
        if (searchInput) searchInput.value = '';
        if (searchClear) searchClear.style.display = 'none';
        this.searchQuery = '';
        this.renderSessions();
    },

    toggle() {
        const drawer = document.getElementById('chat-sidebar-drawer');
        if (!drawer) return;
        const isOpen = drawer.classList.contains('open');
        if (isOpen) {
            this.close();
        } else {
            this.open();
        }
    },

    open() {
        const drawer = document.getElementById('chat-sidebar-drawer');
        const backdrop = document.getElementById('sidebar-backdrop');
        if (!drawer) return;

        drawer.classList.add('open');
        if (backdrop) backdrop.classList.add('active');
        this.renderSessions();
        this.loadMemoryPanel();

        const searchInput = document.getElementById('sidebar-search-input');
        if (searchInput && window.innerWidth > 600) {
            setTimeout(() => searchInput.focus(), 60);
        }
    },

    close() {
        const drawer = document.getElementById('chat-sidebar-drawer');
        const backdrop = document.getElementById('sidebar-backdrop');
        if (drawer) drawer.classList.remove('open');
        if (backdrop) backdrop.classList.remove('active');
        this.editingSessionId = null;
    },

    async newSession() {
        this.activeSessionId = 'session_' + Date.now();
        if (window.ChatState) window.ChatState.currentSessionId = this.activeSessionId;

        const chatWindow = document.getElementById('chat-window');
        if (chatWindow) {
            chatWindow.innerHTML = '';
        }

        window.ChatComposerController?.showStarters();
        this.close();
        await this.renderSessions();
        window.ChatUtils?.showToast('Nueva conversación lista.', 'info', 2200);

        // Foco inmediato en el área de texto del prompt
        const promptInput = document.getElementById('chat-input') || document.getElementById('user-input');
        if (promptInput) promptInput.focus();
    },

    async switchSession(sessionId) {
        if (this.editingSessionId) return; // Evitar cambio mientras edita
        this.activeSessionId = sessionId;
        if (window.ChatState) window.ChatState.currentSessionId = sessionId;

        const chatWindow = document.getElementById('chat-window');
        if (chatWindow) chatWindow.innerHTML = '';

        if (window.ChatStorage && typeof window.ChatStorage.renderHistory === 'function') {
            await window.ChatStorage.renderHistory(sessionId);
        }

        this.close();
        await this.renderSessions();
    },

    async renderSessions() {
        const listEl = document.getElementById('sidebar-sessions-list');
        const countEl = document.getElementById('sidebar-session-count');
        const emptyEl = document.getElementById('sidebar-empty-state');
        const noResultsEl = document.getElementById('sidebar-no-results');
        const toolbarBadge = document.getElementById('sidebar-toolbar-badge');
        if (!listEl || !window.GajeDB) return;

        const [allMsgs, storedSessions] = await Promise.all([
            window.GajeDB.getAllMessages(),
            window.GajeDB.getAllSessions()
        ]);

        const sessionsMetadataMap = new Map();
        (storedSessions || []).forEach(s => sessionsMetadataMap.set(s.sessionId, s));

        if (!allMsgs || allMsgs.length === 0) {
            listEl.innerHTML = '';
            if (countEl) countEl.textContent = '0';
            if (toolbarBadge) toolbarBadge.style.display = 'none';
            if (emptyEl) emptyEl.style.display = 'flex';
            if (noResultsEl) noResultsEl.style.display = 'none';
            return;
        }

        // Agrupar mensajes por sessionId
        const sessionsMap = new Map();
        allMsgs.forEach(m => {
            const sid = m.sessionId || 'default';
            if (!sessionsMap.has(sid)) {
                sessionsMap.set(sid, []);
            }
            sessionsMap.get(sid).push(m);
        });

        const totalCount = sessionsMap.size;
        if (countEl) countEl.textContent = String(totalCount);
        if (toolbarBadge) {
            toolbarBadge.textContent = String(totalCount);
            toolbarBadge.style.display = totalCount > 0 ? 'inline-flex' : 'none';
        }

        // Generar lista de sesiones enriquecida
        const sessionList = [];
        sessionsMap.forEach((msgs, sid) => {
            const meta = sessionsMetadataMap.get(sid);
            const firstUserMsg = msgs.find(m => m.role === 'user');
            const defaultTitle = firstUserMsg ? firstUserMsg.content : (msgs[0]?.content || 'Conversación');
            const cleanTitle = (defaultTitle.replace(/\s+/g, ' ').trim()).slice(0, 48);
            const title = meta?.title || cleanTitle || 'Conversación sin título';
            const lastMsg = msgs[msgs.length - 1];
            const lastActivity = meta?.lastActivity || lastMsg?.savedAt || Date.now();
            const lastTime = lastMsg?.time || this.formatRelativeTime(lastActivity);
            const model = meta?.model || lastMsg?.model || 'GAJE';

            sessionList.push({
                sessionId: sid,
                title: title,
                lastActivity: lastActivity,
                lastTime: lastTime,
                msgCount: msgs.length,
                model: model,
                msgs: msgs
            });
        });

        // Ordenar descendentemente por última actividad
        sessionList.sort((a, b) => b.lastActivity - a.lastActivity);

        // Filtrar por término de búsqueda si existe
        let filteredList = sessionList;
        if (this.searchQuery) {
            const q = this.searchQuery;
            filteredList = sessionList.filter(s => {
                const inTitle = s.title.toLowerCase().includes(q);
                const inMsgs = s.msgs.some(m => (m.content && m.content.toLowerCase().includes(q)));
                return inTitle || inMsgs;
            });
        }

        if (filteredList.length === 0) {
            listEl.innerHTML = '';
            if (emptyEl) emptyEl.style.display = 'none';
            if (noResultsEl) noResultsEl.style.display = 'flex';
            return;
        }

        if (emptyEl) emptyEl.style.display = 'none';
        if (noResultsEl) noResultsEl.style.display = 'none';

        // Agrupar cronológicamente: Hoy, Ayer, Esta Semana, Anteriores
        const groups = {
            today: [],
            yesterday: [],
            week: [],
            older: []
        };

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startOfYesterday = startOfToday - (24 * 60 * 60 * 1000);
        const startOfWeek = startOfToday - (7 * 24 * 60 * 60 * 1000);

        filteredList.forEach(item => {
            const act = item.lastActivity;
            if (act >= startOfToday) {
                groups.today.push(item);
            } else if (act >= startOfYesterday) {
                groups.yesterday.push(item);
            } else if (act >= startOfWeek) {
                groups.week.push(item);
            } else {
                groups.older.push(item);
            }
        });

        let finalHtml = '';
        const groupLabels = [
            { key: 'today', title: 'Hoy' },
            { key: 'yesterday', title: 'Ayer' },
            { key: 'week', title: 'Últimos 7 días' },
            { key: 'older', title: 'Anteriores' }
        ];

        groupLabels.forEach(grp => {
            const items = groups[grp.key];
            if (items && items.length > 0) {
                finalHtml += `<li class="sidebar-date-group-header" role="presentation">${grp.title}</li>`;
                items.forEach(item => {
                    finalHtml += this.renderSessionItemHtml(item);
                });
            }
        });

        listEl.innerHTML = finalHtml;
    },

    renderSessionItemHtml(item) {
        const sid = item.sessionId;
        const isActive = sid === this.activeSessionId ? ' active' : '';
        const isEditing = sid === this.editingSessionId;
        const escapedTitle = window.ChatUtils?.escapeHtml ? window.ChatUtils.escapeHtml(item.title) : item.title;
        const shortModel = (item.model || 'GAJE').replace('.flat', '').replace('.gaje', '');

        if (isEditing) {
            return `
                <li class="sidebar-session-item editing" onclick="event.stopPropagation();">
                    <div class="session-rename-form">
                        <input type="text" id="rename-input-${sid}" class="session-rename-input" value="${escapedTitle}" maxlength="60" aria-label="Editar título de conversación">
                        <div class="session-rename-actions">
                            <button type="button" class="rename-confirm-btn" onclick="window.ChatSidebarController.saveRename('${sid}')" title="Guardar título">✓</button>
                            <button type="button" class="rename-cancel-btn" onclick="window.ChatSidebarController.cancelRename()" title="Cancelar">✕</button>
                        </div>
                    </div>
                </li>
            `;
        }

        return `
            <li class="sidebar-session-item${isActive}" onclick="window.ChatSidebarController.switchSession('${sid}')" role="button" tabindex="0" aria-label="Conversación: ${escapedTitle}">
                <div class="session-info">
                    <div class="session-title-row">
                        <span class="session-title" title="${escapedTitle}">${escapedTitle}</span>
                    </div>
                    <div class="session-meta-row">
                        <span class="session-model-badge">${shortModel}</span>
                        <span class="session-time">${item.lastTime} · ${item.msgCount} msgs</span>
                    </div>
                </div>
                <div class="session-actions-group" onclick="event.stopPropagation();">
                    <button type="button" class="session-action-btn edit-btn" onclick="window.ChatSidebarController.startRename('${sid}', event)" title="Renombrar conversación" aria-label="Renombrar">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-settings"/></svg>
                    </button>
                    <button type="button" class="session-action-btn export-btn" onclick="window.ChatSidebarController.exportSingle('${sid}', event)" title="Exportar conversación (.md)" aria-label="Exportar Markdown">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-download"/></svg>
                    </button>
                    <button type="button" class="session-action-btn del-btn" onclick="window.ChatSidebarController.deleteSession('${sid}', event)" title="Eliminar conversación" aria-label="Eliminar">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-stop"/></svg>
                    </button>
                </div>
            </li>
        `;
    },

    formatRelativeTime(timestamp) {
        if (!timestamp) return 'Reciente';
        const diff = Date.now() - timestamp;
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Ahora';
        if (mins < 60) return `${mins}m`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `${hours}h`;
        const days = Math.floor(hours / 24);
        if (days < 7) return `${days}d`;
        return new Date(timestamp).toLocaleDateString('es-ES', { month: 'short', day: 'numeric' });
    },

    startRename(sessionId, event) {
        if (event) event.stopPropagation();
        this.editingSessionId = sessionId;
        this.renderSessions();
        setTimeout(() => {
            const input = document.getElementById(`rename-input-${sessionId}`);
            if (input) {
                input.focus();
                input.select();
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') this.saveRename(sessionId);
                    if (e.key === 'Escape') this.cancelRename();
                });
            }
        }, 60);
    },

    async saveRename(sessionId) {
        const input = document.getElementById(`rename-input-${sessionId}`);
        if (!input) return;
        const newTitle = (input.value || '').trim();
        if (newTitle && window.GajeDB) {
            await window.GajeDB.updateSessionTitle(sessionId, newTitle);
            window.ChatUtils?.showToast('Título actualizado.', 'success', 2000);
        }
        this.editingSessionId = null;
        await this.renderSessions();
    },

    cancelRename() {
        this.editingSessionId = null;
        this.renderSessions();
    },

    async exportSingle(sessionId, event) {
        if (event) event.stopPropagation();
        if (!window.GajeDB) return;
        const res = await window.GajeDB.exportSessionMarkdown(sessionId);
        if (res) {
            window.ChatUtils?.showToast('Conversación exportada en Markdown.', 'success', 2500);
        } else {
            window.ChatUtils?.showToast('No se pudo exportar la conversación.', 'error', 3000);
        }
    },

    armInlineConfirm(btn, armedText = '¿Seguro?', timeoutMs = 4000) {
        if (!btn) return;
        if (!btn.dataset.originalHtml) {
            btn.dataset.originalHtml = btn.innerHTML;
        }
        btn.dataset.confirmArmed = 'true';
        btn.classList.add('confirm-armed');
        btn.textContent = armedText;
        if (btn._confirmTimer) clearTimeout(btn._confirmTimer);
        btn._confirmTimer = setTimeout(() => this.disarmInlineConfirm(btn), timeoutMs);
    },

    disarmInlineConfirm(btn) {
        if (!btn) return;
        if (btn._confirmTimer) {
            clearTimeout(btn._confirmTimer);
            btn._confirmTimer = null;
        }
        btn.dataset.confirmArmed = 'false';
        btn.classList.remove('confirm-armed');
        if (btn.dataset.originalHtml) {
            btn.innerHTML = btn.dataset.originalHtml;
        }
    },

    async deleteSession(sessionId, event) {
        if (event) event.stopPropagation();
        if (!window.GajeDB) return;

        const btn = event?.currentTarget || event?.target?.closest?.('.del-btn');
        if (btn && btn.dataset.confirmArmed !== 'true') {
            this.armInlineConfirm(btn, '✓?', 4000);
            window.ChatUtils?.showToast('Pulsa de nuevo para eliminar esta conversación.', 'warning', 2500);
            return;
        }
        if (btn) this.disarmInlineConfirm(btn);

        try {
            await window.GajeDB.deleteMessagesBySession(sessionId);
            if (this.activeSessionId === sessionId) {
                this.activeSessionId = 'default';
                if (window.ChatState) window.ChatState.currentSessionId = 'default';
                const chatWindow = document.getElementById('chat-window');
                if (chatWindow) chatWindow.innerHTML = '';
                window.ChatComposerController?.showStarters();
            }
            await this.renderSessions();
            window.ChatUtils?.showToast('Conversación eliminada.', 'info', 2500);
        } catch (e) {
            console.warn('[Sidebar] Error eliminando sesión:', e);
        }
    },

    _isNativeMemoryAvailable() {
        const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        return isLocalHost && window.ChatState?.engineMode === 'native';
    },

    _getLocalFacts() {
        try {
            const raw = localStorage.getItem('gaje_local_gmem_facts');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            return [];
        }
    },

    _saveLocalFacts(facts) {
        try {
            localStorage.setItem('gaje_local_gmem_facts', JSON.stringify(facts));
        } catch (_) {}
    },

    async loadMemoryPanel() {
        const countEl = document.getElementById('sidebar-gmem-count');
        const modeEl = document.getElementById('sidebar-gmem-mode');
        const listEl = document.getElementById('sidebar-gmem-list');
        const emptyEl = document.getElementById('sidebar-gmem-empty');
        if (!listEl) return;

        let entries = [];
        let total = 0;
        let modeLabel = 'Local';
        this.gmemSource = 'local';

        if (this._isNativeMemoryAvailable()) {
            try {
                const res = await fetch('/api/memory');
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.status !== 'none') {
                        this.gmemSource = 'native';
                        modeLabel = 'Nativo';
                        total = data.total_facts || 0;
                        if (Array.isArray(data.entries)) {
                            entries = data.entries;
                        } else if (Array.isArray(data.sample_facts)) {
                            entries = data.sample_facts.map((t, idx) => ({
                                id: idx + 1,
                                niche: 'documental',
                                text: t
                            }));
                        }
                    }
                }
            } catch (err) {
                console.debug('[Sidebar .gmem] Fallback a memoria local:', err);
            }
        }

        if (this.gmemSource === 'local') {
            entries = this._getLocalFacts();
            total = entries.length;
            modeLabel = 'IndexedDB';
        }

        if (countEl) countEl.textContent = String(total);
        if (modeEl) modeEl.textContent = modeLabel;

        if (!entries.length) {
            listEl.innerHTML = '';
            if (emptyEl) emptyEl.style.display = 'block';
            return;
        }

        if (emptyEl) emptyEl.style.display = 'none';
        const esc = (s) => (window.ChatUtils?.escapeHtml ? window.ChatUtils.escapeHtml(s) : String(s).replace(/[<>&"]/g, ''));
        listEl.innerHTML = entries.map((item) => {
            const niche = esc(item.niche || 'documental');
            const text = esc(item.text || '');
            const idNum = Number(item.id);
            return `
                <li class="gmem-item" data-fact-id="${idNum}" data-fact-niche="${niche}">
                    <div class="gmem-item-body">
                        <span class="gmem-niche-tag">${niche}</span>
                        <span class="gmem-item-text">${text}</span>
                    </div>
                    <button type="button" class="gmem-delete-btn" onclick="window.ChatSidebarController.deleteMemoryFact(${idNum}, '${niche}')" title="Eliminar recuerdo" aria-label="Eliminar recuerdo">✕</button>
                </li>
            `;
        }).join('');
    },

    async saveFactDirect(rawText, niche = 'documental') {
        const text = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
        if (!text) return false;

        if (this._isNativeMemoryAvailable()) {
            try {
                const res = await fetch('/api/memory/remember', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text, niche })
                });
                if (res.ok) {
                    await this.loadMemoryPanel();
                    window.ChatUtils?.showToast('Guardado en memoria nativa .gmem.', 'success', 2400);
                    return true;
                }
            } catch (err) {
                console.warn('[Sidebar .gmem] Error en saveFactDirect nativo, usando fallback local:', err);
            }
        }

        const facts = this._getLocalFacts();
        const nextId = facts.reduce((max, f) => Math.max(max, Number(f.id) || 0), 0) + 1;
        facts.unshift({ id: nextId, niche, text, savedAt: Date.now() });
        this._saveLocalFacts(facts);
        await this.loadMemoryPanel();
        window.ChatUtils?.showToast('Guardado en memoria local .gmem.', 'success', 2400);
        return true;
    },

    async addMemoryFact() {
        const input = document.getElementById('sidebar-gmem-input');
        const nicheSelect = document.getElementById('sidebar-gmem-niche');
        if (!input) return;

        const text = (input.value || '').trim();
        const niche = nicheSelect ? nicheSelect.value : 'documental';
        if (!text) return;

        const ok = await this.saveFactDirect(text, niche);
        if (ok) input.value = '';
    },

    async deleteMemoryFact(id, niche) {
        if (this.gmemSource === 'native') {
            try {
                const res = await fetch('/api/memory/entry', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: Number(id), niche })
                });
                if (res.ok) {
                    await this.loadMemoryPanel();
                    window.ChatUtils?.showToast('Recuerdo eliminado de .gmem.', 'info', 2200);
                    return;
                }
            } catch (err) {
                console.warn('[Sidebar .gmem] Error DELETE /api/memory/entry:', err);
            }
        }

        const facts = this._getLocalFacts().filter((f) => Number(f.id) !== Number(id));
        this._saveLocalFacts(facts);
        await this.loadMemoryPanel();
        window.ChatUtils?.showToast('Recuerdo eliminado.', 'info', 2200);
    },

    async consolidateMemory() {
        if (this.gmemSource === 'native') {
            try {
                const res = await fetch('/api/memory/consolidate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ dedup_threshold: 0.97 })
                });
                if (res.ok) {
                    await this.loadMemoryPanel();
                    window.ChatUtils?.showToast('Memoria .gmem consolidada y desduplicada.', 'success', 2600);
                    return;
                }
            } catch (err) {
                console.warn('[Sidebar .gmem] Error POST /api/memory/consolidate:', err);
            }
        }

        const seen = new Set();
        const deduped = this._getLocalFacts().filter((f) => {
            const key = `${f.niche}:${(f.text || '').trim().toLowerCase()}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        this._saveLocalFacts(deduped);
        await this.loadMemoryPanel();
        window.ChatUtils?.showToast('Memoria local consolidada.', 'success', 2400);
    }
};
