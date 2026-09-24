/* =============================================================================
   🧬 GAJE — static/js/chat/telemetry.js
   Controlador del HUD de Telemetría, Épocas de Memoria y Respaldo de BD.
   ============================================================================= */

window.ChatTelemetryController = {
    _initialized: false,

    ensureStylesheet() {
        if (document.getElementById('gaje-dashboard-css')) return;
        const link = document.createElement('link');
        link.id = 'gaje-dashboard-css';
        link.rel = 'stylesheet';
        link.href = window.GAJE_CONFIG ? window.GAJE_CONFIG.assetUrl('static/css/dashboard.css') : 'static/css/dashboard.css';
        document.head.appendChild(link);
    },

    async ensureModal() {
        this.ensureStylesheet();
        let modal = document.getElementById('metrics-monitor-modal');
        if (modal) {
            if (!this._initialized) this.bindModalListeners(modal);
            return modal;
        }

        const url = window.GAJE_CONFIG ? window.GAJE_CONFIG.assetUrl('static/partials/metrics_modal.html') : 'static/partials/metrics_modal.html';
        try {
            const resp = await fetch(url);
            if (resp.ok) {
                const html = await resp.text();
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = html.trim();
                modal = tempDiv.firstElementChild;
                if (modal) {
                    document.body.appendChild(modal);
                    this.bindModalListeners(modal);
                    return modal;
                }
            }
        } catch (err) {
            console.warn('[Telemetry] No se pudo cargar metrics_modal.html:', err);
        }
        return document.getElementById('metrics-monitor-modal');
    },

    init() {
        const openHeaderBtn = document.getElementById('y2k-open-monitor-btn');
        const openSidebarBtn = document.getElementById('sidebar-open-monitor-btn');

        if (openHeaderBtn) openHeaderBtn.addEventListener('click', () => this.openModal());
        if (openSidebarBtn) openSidebarBtn.addEventListener('click', () => this.openModal());

        window.addEventListener('gaje:db:changed', () => this.updateStorageTabStats());
    },

    bindModalListeners(modal) {
        if (!modal || this._initialized) return;
        this._initialized = true;

        if (!('closedBy' in HTMLDialogElement.prototype)) {
            modal.addEventListener('click', (event) => {
                if (event.target !== modal) return;
                const rect = modal.getBoundingClientRect();
                const isInside = (
                    rect.top <= event.clientY &&
                    event.clientY <= rect.top + rect.height &&
                    rect.left <= event.clientX &&
                    event.clientX <= rect.left + rect.width
                );
                if (!isInside) this.closeModal(modal);
            });
        }

        const closeDot = document.getElementById('modal-close-dot');
        const closeBtn = document.getElementById('modal-close-btn');
        const touchCloseBtn = document.getElementById('modal-mobile-close-btn');
        if (closeDot) closeDot.addEventListener('click', () => this.closeModal(modal));
        if (closeBtn) closeBtn.addEventListener('click', () => this.closeModal(modal));
        if (touchCloseBtn) touchCloseBtn.addEventListener('click', () => this.closeModal(modal));

        const minDot = document.getElementById('modal-min-dot');
        const maxDot = document.getElementById('modal-max-dot');
        if (minDot) {
            minDot.addEventListener('click', () => {
                modal.style.maxWidth = '860px';
                modal.style.width = '92vw';
            });
        }
        if (maxDot) {
            maxDot.addEventListener('click', () => {
                if (modal.style.maxWidth === '98vw') {
                    modal.style.maxWidth = '860px';
                    modal.style.width = '92vw';
                } else {
                    modal.style.maxWidth = '98vw';
                    modal.style.width = '98vw';
                }
            });
        }

        const tabs = modal.querySelectorAll('.seg-tab');
        const panes = modal.querySelectorAll('.tab-pane');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                tabs.forEach(t => {
                    t.classList.remove('active');
                    t.setAttribute('aria-selected', 'false');
                });
                panes.forEach(p => {
                    p.classList.remove('active');
                    p.setAttribute('hidden', '');
                });

                tab.classList.add('active');
                tab.setAttribute('aria-selected', 'true');
                const targetId = tab.getAttribute('data-tab');
                const targetPane = document.getElementById(targetId);
                if (targetPane) {
                    targetPane.classList.add('active');
                    targetPane.removeAttribute('hidden');
                }
                if (targetId === 'tab-model') this.updateModelTabStats();
                if (targetId === 'tab-island') this.updateEpochsTab();
                if (targetId === 'tab-dna') this.updateDnaTab();
                if (targetId === 'tab-hardware') this.updateHardwareTab();
                if (targetId === 'tab-alerts') this.updateAlertsTab();
                if (targetId === 'tab-storage') this.updateStorageTabStats();
            });
        });

        this.bindStorageActions();
        this.bindEpochActions();
        this.bindAlertsActions();
    },

    async openModal(explicitModal) {
        const modal = explicitModal || await this.ensureModal();
        if (!modal) return;
        this.updateModelTabStats();
        this.updateStorageTabStats();
        this.updateEpochsTab();
        this.updateDnaTab();
        this.updateHardwareTab();
        this.updateAlertsTab();
        if (typeof modal.showModal === 'function') {
            modal.showModal();
        } else {
            modal.setAttribute('open', '');
        }
    },

    updateModelTabStats() {
        const modelSelect = document.getElementById('model-select');
        const selectedModel = modelSelect ? modelSelect.value : (window.ChatState?.activeModel || 'max.gaje');
        const meta = window.GAJE_CONFIG?.getModelMeta(selectedModel) || {};

        const nameEl = document.getElementById('modal-model-name-val');
        const archEl = document.getElementById('modal-model-arch-val');
        const blocksEl = document.getElementById('modal-model-blocks-val');
        const dimEl = document.getElementById('modal-model-dim-val');
        const headsEl = document.getElementById('modal-model-heads-val');
        const tokEl = document.getElementById('modal-model-tok-val');
        const badgeEl = document.getElementById('modal-model-badge');
        const ramEl = document.getElementById('modal-model-ram-val');
        const fileSizeEl = document.getElementById('modal-model-filesize-val');
        const loadLatEl = document.getElementById('modal-model-loadlat-val');
        const tpsEl = document.getElementById('modal-infer-tps-val');
        const tokCountEl = document.getElementById('modal-infer-tokcount-val');
        const decodeTimeEl = document.getElementById('modal-infer-decodetime-val');

        if (nameEl) nameEl.innerText = selectedModel;
        if (archEl) archEl.innerText = meta.arch || 'Qwen2.5 / SmolLM2 (Q4_0+FP32)';
        if (badgeEl) badgeEl.innerText = meta.badge || 'Q4_0 Zero-Copy';
        if (ramEl) ramEl.innerText = meta.ramMb ? `~${meta.ramMb} MB (RSS)` : (window.ChatState?.modelRam || '~120 MB');
        if (fileSizeEl) fileSizeEl.innerText = meta.sizeMb ? `${meta.sizeMb} MB` : (window.ChatState?.modelSize || '99.6 MB');
        if (tokEl) tokEl.innerText = meta.tokenizer || (selectedModel.endsWith('.gaje') ? 'GTOK v1.0 Nativo Incrustado' : 'HuggingFace BPE Tokenizer');
        if (loadLatEl) loadLatEl.innerText = window.ChatState?.modelLoadLatencyMs ? `${window.ChatState.modelLoadLatencyMs.toFixed(1)} ms` : '< 2.0 ms (Zero-Copy)';

        if (meta.blocks) {
            if (blocksEl) blocksEl.innerText = `${meta.blocks} Bloques`;
            if (dimEl) dimEl.innerText = String(meta.dim);
            if (headsEl) headsEl.innerText = meta.heads;
        } else if (selectedModel.includes('0_5b') || selectedModel.includes('0.5b')) {
            if (blocksEl) blocksEl.innerText = '24 Bloques';
            if (dimEl) dimEl.innerText = '896';
            if (headsEl) headsEl.innerText = '14 Heads / 2 KV (GQA 7x)';
        } else if (selectedModel.includes('1.5b') || selectedModel.includes('1_5b')) {
            if (blocksEl) blocksEl.innerText = '28 Bloques';
            if (dimEl) dimEl.innerText = '1536';
            if (headsEl) headsEl.innerText = '12 Heads / 2 KV (GQA 6x)';
        } else if (selectedModel.includes('3b') || selectedModel.includes('3B')) {
            if (blocksEl) blocksEl.innerText = '36 Bloques';
            if (dimEl) dimEl.innerText = '2048';
            if (headsEl) headsEl.innerText = '16 Heads / 2 KV (GQA 8x)';
        } else if (selectedModel.includes('7b') || selectedModel.includes('7B')) {
            if (blocksEl) blocksEl.innerText = '28 Bloques';
            if (dimEl) dimEl.innerText = '3584';
            if (headsEl) headsEl.innerText = '28 Heads / 4 KV (GQA 7x)';
        } else if (selectedModel.includes('max') || selectedModel.endsWith('.gaje')) {
            if (blocksEl) blocksEl.innerText = '8 Bloques';
            if (dimEl) dimEl.innerText = '256';
            if (headsEl) headsEl.innerText = '8 Heads / 2 KV (GQA 4x)';
        } else {
            if (blocksEl) blocksEl.innerText = '30 Bloques';
            if (dimEl) dimEl.innerText = '576';
            if (headsEl) headsEl.innerText = '9 Heads / 3 KV (GQA 3x)';
        }

        const lastTps = window.ChatState?.lastTps;
        const totalToks = window.ChatState?.totalTokensGenerated || 0;
        const totalSecs = window.ChatState?.totalDecodeTime || 0;

        if (tpsEl) tpsEl.innerText = lastTps ? `${lastTps.toFixed(1)} tok/s` : (window.ChatState?.engineMode === 'wasm' ? 'WASM Local' : 'Nativo Rust');
        if (tokCountEl) tokCountEl.innerText = `${totalToks} tokens`;
        if (decodeTimeEl) decodeTimeEl.innerText = `${totalSecs.toFixed(2)} s`;
    },

    closeModal(modal) {
        const target = modal || document.getElementById('metrics-monitor-modal');
        if (!target) return;
        if (typeof target.close === 'function') {
            target.close();
        } else {
            target.removeAttribute('open');
        }
    },

    updateDnaTab() {
        const modalDna = document.getElementById('modal-dna-strand');
        const mainDna = document.getElementById('dna-strand');
        if (modalDna && mainDna && mainDna.childNodes.length > 0) {
            modalDna.innerHTML = mainDna.innerHTML;
        }

        const ratioEl = document.getElementById('modal-ratio-val');
        const bpcEl = document.getElementById('modal-bpc-val');
        const pplEl = document.getElementById('modal-ppl-val');
        const dnaLenEl = document.getElementById('modal-dna-len-val');

        const mainRatio = document.getElementById('ratio-val')?.innerText;
        const mainBpc = document.getElementById('bpc-val')?.innerText;
        const mainPpl = document.getElementById('ppl-val')?.innerText;

        if (ratioEl && mainRatio && mainRatio !== '—') ratioEl.innerText = mainRatio;
        if (bpcEl && mainBpc && mainBpc !== '—') bpcEl.innerText = mainBpc;
        if (pplEl && mainPpl && mainPpl !== '—') pplEl.innerText = mainPpl;

        if (dnaLenEl && modalDna) {
            const count = modalDna.querySelectorAll('.base').length;
            if (count > 0) dnaLenEl.innerText = `${count} bases`;
        }
    },

    async updateHardwareTab() {
        const sfEl = document.getElementById('modal-sf-val');
        const hdEl = document.getElementById('modal-hd-val');
        const archEl = document.getElementById('modal-arch-val');
        const simdEl = document.getElementById('modal-simd-val');
        const coresEl = document.getElementById('modal-cores-val');
        const gpuEl = document.getElementById('modal-gpu-val');

        const profile = window.GAJE_CONFIG ? window.GAJE_CONFIG.getHardwareProfile() : {};
        if (coresEl && profile.hardwareConcurrency) {
            coresEl.innerText = `${profile.hardwareConcurrency} Cores`;
        }

        const isWasm = window.ChatState?.engineMode === 'wasm';
        if (!isWasm && !window.ChatToolbarController?.isStaticEnvironment()) {
            try {
                const res = await fetch('/api/info');
                if (res.ok) {
                    const info = await res.json();
                    if (sfEl && info.runtime) sfEl.innerText = info.runtime;
                    if (hdEl && info.cpu_model) hdEl.innerText = info.cpu_model;
                    if (archEl && info.architecture) archEl.innerText = info.architecture;
                    if (simdEl && info.simd_support) simdEl.innerText = info.simd_support;
                    if (coresEl && info.logical_cores) coresEl.innerText = `${info.logical_cores} Cores`;
                    if (gpuEl && info.gpu_device) gpuEl.innerText = info.gpu_device;
                    return;
                }
            } catch (e) {
                // Fallback dinámico del cliente
            }
        }

        if (sfEl) sfEl.innerText = isWasm ? 'WASM SIMD128 + Web Worker' : 'Rust Nativo (CLI / mmap)';
        if (archEl) {
            const ua = navigator.userAgent || '';
            let arch = 'Desconocida';
            if (ua.includes('x86_64') || ua.includes('x64') || ua.includes('Win64') || ua.includes('WOW64')) arch = 'x86_64';
            else if (ua.includes('aarch64') || ua.includes('arm64') || ua.includes('ARM')) arch = 'AArch64 / ARM64';
            archEl.innerText = arch;
        }
        if (simdEl) simdEl.innerText = profile.hasSimd ? 'WASM SIMD128 (Activo)' : 'Escalar (Sin SIMD)';
        if (hdEl) hdEl.innerText = profile.deviceMemoryGb ? `${profile.deviceMemoryGb} GB RAM Detectada` : 'Dispositivo Local';
    },

    updateAlertsTab() {
        const container = document.getElementById('modal-system-alerts-container');
        if (!container) return;
        const logs = window.gajeDevLogs || [];
        if (logs.length === 0) {
            container.innerHTML = '<div class="system-alert-item">[00:00:00] Núcleo GAJE iniciado. Listo para compresión semántica.</div>';
            return;
        }
        container.innerHTML = logs.slice(-20).map(l => {
            const icon = l.type === 'error' ? '❌' : (l.type === 'warn' ? '⚠️' : 'ℹ️');
            return `<div class="system-alert-item"><span style="opacity:0.7">[${l.time}]</span> ${icon} ${l.text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`;
        }).join('');
        container.scrollTop = container.scrollHeight;
    },

    async updateStorageTabStats() {
        if (!window.GajeDB) return;
        const countEl = document.getElementById('modal-storage-msg-count');
        const usageEl = document.getElementById('modal-storage-usage-val');
        const quotaEl = document.getElementById('modal-storage-quota-val');

        const count = await window.GajeDB.getMessageCount();
        const est = await window.GajeDB.getStorageEstimate();

        if (countEl) countEl.innerText = `${count} mensajes`;
        if (usageEl) usageEl.innerText = est.usageFormatted;
        if (quotaEl) quotaEl.innerText = est.quotaFormatted !== 'N/A' ? `${est.quotaFormatted} (${est.percentUsed}% en uso)` : 'Ilimitada / No restringida';

        // Inspección de modelos cacheados en OPFS
        const opfsModelsEl = document.getElementById('modal-opfs-models-val');
        const opfsUsageEl = document.getElementById('modal-opfs-usage-val');
        if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory) {
            try {
                const root = await navigator.storage.getDirectory();
                let opfsCount = 0;
                let opfsBytes = 0;
                for await (const [name, handle] of root.entries()) {
                    if (name.endsWith('.flat') || name.endsWith('.gaje')) {
                        opfsCount++;
                        if (handle.getFile) {
                            const file = await handle.getFile();
                            opfsBytes += file.size;
                        }
                    }
                }
                if (opfsModelsEl) opfsModelsEl.innerText = `${opfsCount} modelo(s)`;
                if (opfsUsageEl) opfsUsageEl.innerText = `${(opfsBytes / (1024 * 1024)).toFixed(1)} MB`;
            } catch (e) {
                if (opfsModelsEl) opfsModelsEl.innerText = 'No accesible';
            }
        } else {
            if (opfsModelsEl) opfsModelsEl.innerText = 'No soportado';
            if (opfsUsageEl) opfsUsageEl.innerText = 'N/A';
        }
    },

    async updateEpochsTab() {
        const tableBody = document.getElementById('modal-epochs-table-body');
        const feedback = document.getElementById('epoch-action-feedback');
        const modelSelect = document.getElementById('model-select');
        if (!tableBody) return;

        const selectedModel = modelSelect ? modelSelect.value : (window.ChatState?.activeModel || 'max.gaje');
        const organism = selectedModel.replace('.flat', '').replace('.gaje', '');

        // En modo estático Zero-Server (WASM / Vercel), sintetizar datos de época sin consultar backend
        if (window.ChatToolbarController?.isStaticEnvironment() || window.ChatState?.engineMode === 'wasm') {
            tableBody.innerHTML = `
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.04); background: rgba(56, 189, 248, 0.08);">
                    <td style="padding: 0.4rem; font-weight: bold; color: var(--neon-cyan);">★ 0</td>
                    <td style="padding: 0.4rem; color: var(--text-muted);">None</td>
                    <td style="padding: 0.4rem;"><span style="display: inline-block; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.65rem; background: rgba(74, 222, 128, 0.14); color: #4ade80; border: 1px solid rgba(74, 222, 128, 0.35);">GENESIS</span></td>
                    <td style="padding: 0.4rem;">${window.ChatState?.autonomic?.interactions || 0}</td>
                    <td style="padding: 0.4rem; font-family: monospace; font-size: 0.68rem; color: var(--text-muted);">Soberano (WASM)</td>
                    <td style="padding: 0.4rem; color: var(--text-muted);">Memoria genómica .gmem persistente en IndexedDB</td>
                    <td style="padding: 0.4rem; text-align: center;"><span style="font-size: 0.65rem; color: var(--neon-cyan);">ACTIVA</span></td>
                </tr>
            `;
            return;
        }

        try {
            let res = await fetch(`/api/memory/epochs?organism=${encodeURIComponent(organism)}`).catch(() => null);
            if (!res || !res.ok) {
                // Fallback a API nativa unificada de memoria (.gmem v2)
                res = await fetch('/api/memory').catch(() => null);
                if (res && res.ok) {
                    const memData = await res.json();
                    tableBody.innerHTML = '';
                    const niches = memData.niches_detail || [];
                    if (niches.length === 0) {
                        tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 0.8rem; color: var(--text-muted);">Sin nichos activos (Total recuerdos: ${memData.total_memories || 0})</td></tr>`;
                    } else {
                        niches.forEach((n, idx) => {
                            const tr = document.createElement('tr');
                            tr.style.borderBottom = '1px solid rgba(255,255,255,0.04)';
                            tr.innerHTML = `
                                <td style="padding: 0.4rem; font-weight: bold; color: var(--neon-cyan);">★ ${idx + 1}</td>
                                <td style="padding: 0.4rem; color: var(--text-muted);">${n.name}</td>
                                <td style="padding: 0.4rem;"><span style="display: inline-block; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.65rem; background: rgba(74, 222, 128, 0.14); color: #4ade80; border: 1px solid rgba(74, 222, 128, 0.35);">SOBERANO</span></td>
                                <td style="padding: 0.4rem;">${n.count}</td>
                                <td style="padding: 0.4rem; font-family: monospace; font-size: 0.68rem; color: var(--text-muted);">τ = ${n.threshold}</td>
                                <td style="padding: 0.4rem; color: var(--text-muted);">Centrado L2: ${memData.whitening_active ? 'Activo' : (memData.whitening_missing ? 'Ausente (Fallback τ*=0.50)' : 'Inactivo')}</td>
                                <td style="padding: 0.4rem; text-align: center;"><span style="font-size: 0.65rem; color: var(--neon-cyan);">ACTIVO</span></td>
                            `;
                            tableBody.appendChild(tr);
                        });
                    }
                    return;
                }
            }

            if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 'offline'}`);
            const data = await res.json();
            if (!data || data.error || !data.epochs) {
                tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 0.8rem; color: var(--text-muted);">${data?.error || 'Sin épocas registradas'}</td></tr>`;
                return;
            }

            tableBody.innerHTML = '';
            data.epochs.forEach(ep => {
                const isActive = ep.epoch_id === data.active_epoch_id;
                const tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid rgba(255,255,255,0.04)';
                if (isActive) tr.style.background = 'rgba(56, 189, 248, 0.08)';

                const verdictColor = ep.verdict === 'PROMOTED' || ep.verdict === 'SEALED' ? '#4ade80' : (ep.verdict === 'REJECTED' ? '#f87171' : '#38bdf8');
                const badge = `<span style="display: inline-block; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.65rem; background: ${verdictColor}22; color: ${verdictColor}; border: 1px solid ${verdictColor}55;">${ep.verdict}</span>`;
                const dateStr = ep.created_at ? ep.created_at.substring(0, 19).replace('T', ' ') : '—';

                tr.innerHTML = `
                    <td style="padding: 0.4rem; font-weight: ${isActive ? 'bold' : 'normal'}; color: ${isActive ? 'var(--neon-cyan)' : 'inherit'};">
                        ${isActive ? '★ ' : ''}${ep.epoch_id}
                    </td>
                    <td style="padding: 0.4rem; color: var(--text-muted);">${ep.parent_epoch}</td>
                    <td style="padding: 0.4rem;">${badge}</td>
                    <td style="padding: 0.4rem;">${ep.entries_count}</td>
                    <td style="padding: 0.4rem; font-family: monospace; font-size: 0.68rem; color: var(--text-muted);">${dateStr}</td>
                    <td style="padding: 0.4rem; color: var(--text-muted); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${ep.comment}">${ep.comment}</td>
                    <td style="padding: 0.4rem; text-align: center;">
                        ${isActive ? '<span style="font-size: 0.65rem; color: var(--neon-cyan);">ACTIVA</span>' : `<button class="apple-pill-btn btn-rollback-epoch" data-epoch-id="${ep.epoch_id}" style="font-size: 0.62rem; padding: 0.15rem 0.45rem;">⚡ Rollback</button>`}
                    </td>
                `;
                tableBody.appendChild(tr);
            });

            tableBody.querySelectorAll('.btn-rollback-epoch').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const epId = parseInt(e.target.getAttribute('data-epoch-id'), 10);
                    if (!epId) return;
                    if (feedback) {
                        feedback.style.display = 'block';
                        feedback.innerText = `Ejecutando rollback determinista a Época ${epId}...`;
                    }
                    try {
                        const rbRes = await fetch('/api/memory/epochs/rollback', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ organism, epoch_id: epId })
                        });
                        const rbData = await rbRes.json();
                        if (feedback) {
                            feedback.innerText = `✓ Rollback completado a Época ${rbData.active_epoch_id}`;
                            setTimeout(() => { feedback.style.display = 'none'; }, 3000);
                        }
                        this.updateEpochsTab();
                    } catch (err) {
                        if (feedback) feedback.innerText = `Error: ${err.message}`;
                    }
                });
            });
        } catch (err) {
            tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 0.8rem; color: #f87171;">Error cargando épocas: ${err.message}</td></tr>`;
        }
    },

    bindEpochActions() {
        const btnSnapshot = document.getElementById('btn-epoch-snapshot');
        const btnSleep = document.getElementById('btn-epoch-sleep');
        const btnRefresh = document.getElementById('btn-epoch-refresh');
        const feedback = document.getElementById('epoch-action-feedback');
        const modelSelect = document.getElementById('model-select');
        const engineModeSelect = document.getElementById('engine-mode-select');

        if (btnRefresh) btnRefresh.addEventListener('click', () => this.updateEpochsTab());

        if (btnSnapshot) {
            btnSnapshot.addEventListener('click', async () => {
                const selectedModel = modelSelect ? modelSelect.value : (window.ChatState?.activeModel || 'max.gaje');
                const organism = selectedModel.replace('.flat', '').replace('.gaje', '');
                const comment = prompt('Comentario para el Snapshot de Memoria:', 'Snapshot Manual Web UI');
                if (comment === null) return;
                if (feedback) {
                    feedback.style.display = 'block';
                    feedback.innerText = 'Creando snapshot inmutable de memoria...';
                }
                try {
                    const res = await fetch('/api/memory/epochs/snapshot', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ organism, comment })
                    });
                    const data = await res.json();
                    if (feedback) {
                        feedback.innerText = `✓ Snapshot creado: Época ID ${data.epoch_id}`;
                        setTimeout(() => { feedback.style.display = 'none'; }, 3500);
                    }
                    this.updateEpochsTab();
                } catch (err) {
                    if (feedback) feedback.innerText = `Error: ${err.message}`;
                }
            });
        }

        if (btnSleep) {
            btnSleep.addEventListener('click', async () => {
                const selectedModel = modelSelect ? modelSelect.value : (window.ChatState?.activeModel || 'max.gaje');
                const organism = selectedModel.replace('.flat', '').replace('.gaje', '');
                if (feedback) {
                    feedback.style.display = 'block';
                    feedback.innerText = '💤 Ejecutando Ciclo de Sueño: Consolidando y podando memoria volátil...';
                }
                try {
                    if (engineModeSelect && engineModeSelect.value === 'wasm') {
                        const worker = window.ChatEngineController?.initWasmWorker();
                        const sleepResult = await new Promise((resolve, reject) => {
                            const handler = (ev) => {
                                if (ev.data.status === 'sleep_cycle_completed') {
                                    worker.removeEventListener('message', handler);
                                    resolve(ev.data);
                                } else if (ev.data.status === 'error') {
                                    worker.removeEventListener('message', handler);
                                    reject(new Error(ev.data.error));
                                }
                            };
                            worker.addEventListener('message', handler);
                            worker.postMessage({ action: 'sleep_cycle', payload: { dedupThreshold: 0.95 } });
                        });

                        worker.postMessage({ action: 'export_memory', payload: { niche: 'documental' } });
                        const expHandler = async (ev) => {
                            if (ev.data.status === 'memory_exported' && window.GajeDB) {
                                worker.removeEventListener('message', expHandler);
                                await window.GajeDB.saveMemoryIsland(selectedModel, 'documental', ev.data.buffer);
                            }
                        };
                        worker.addEventListener('message', expHandler);

                        if (feedback) {
                            const s = sleepResult.stats || {};
                            feedback.innerText = `✓ [WASM] Ciclo de Sueño completado: ${s.episodic_transferred || 0} transferidos, ${s.duplicates_pruned || 0} podados (Total: ${s.total_documental_entries || 0} docs)`;
                            setTimeout(() => { feedback.style.display = 'none'; }, 4500);
                        }
                        return;
                    }

                    let res = await fetch('/api/memory/consolidate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ dedup_threshold: 0.95 })
                    }).catch(() => null);

                    if (!res || !res.ok) {
                        res = await fetch('/api/memory/epochs/consolidate', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ organism, dedup_threshold: 0.95 })
                        });
                    }

                    const data = await res.json();
                    if (feedback) {
                        const s = data.stats || {};
                        const removed = data.removed !== undefined ? data.removed : (s.duplicates_pruned || 0);
                        feedback.innerText = `✓ Ciclo de consolidación completado (${removed} duplicados podados)`;
                        setTimeout(() => { feedback.style.display = 'none'; }, 4500);
                    }
                    this.updateEpochsTab();
                } catch (err) {
                    if (feedback) feedback.innerText = `Error: ${err.message}`;
                }
            });
        }
    },

    bindStorageActions() {
        const chatWindow = document.getElementById('chat-window');
        const openHistoryBtn = document.getElementById('modal-open-history-btn');
        if (openHistoryBtn) {
            openHistoryBtn.addEventListener('click', () => {
                this.closeModal();
                if (window.ChatSidebarController) {
                    window.ChatSidebarController.open();
                }
            });
        }

        const exportDbBtn = document.getElementById('modal-export-db-btn');
        if (exportDbBtn) {
            exportDbBtn.addEventListener('click', async () => {
                if (window.GajeDB) await window.GajeDB.exportFullDatabase();
            });
        }

        const importDbBtn = document.getElementById('modal-import-db-btn');
        const importDbFile = document.getElementById('modal-import-db-file');
        if (importDbBtn && importDbFile) {
            importDbBtn.addEventListener('click', () => importDbFile.click());
            importDbFile.addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = async (evt) => {
                    if (window.GajeDB) {
                        const res = await window.GajeDB.importFullDatabase(evt.target.result);
                        if (res.success) {
                            alert(`✅ Base de datos restaurada con éxito: ${res.count} mensajes.`);
                            if (chatWindow) chatWindow.innerHTML = '';
                            await window.ChatStorage?.renderHistory();
                        } else {
                            alert(`❌ Error al importar backup: ${res.error}`);
                        }
                    }
                };
                reader.readAsText(file);
                importDbFile.value = '';
            });
        }

        const clearDbBtn = document.getElementById('modal-clear-db-btn');
        if (clearDbBtn) {
            clearDbBtn.addEventListener('click', async () => {
                if (confirm('¿Estás seguro de que deseas vaciar completamente la base de datos local IndexedDB? Esta acción es irreversible.')) {
                    if (window.GajeDB) {
                        await window.GajeDB.clearAllMessages();
                        if (chatWindow) chatWindow.innerHTML = '';
                        this.updateStorageTabStats();
                    }
                }
            });
        }

        const clearCacheBtn = document.getElementById('modal-clear-cache-btn');
        if (clearCacheBtn) {
            clearCacheBtn.addEventListener('click', async () => {
                if (confirm('¿Deseas purgar todos los modelos descargados en la caché local (OPFS e IndexedDB)?')) {
                    if (window.GajeDB) {
                        await window.GajeDB.clearModelCache();
                        alert('✓ Caché de modelos locales purgada exitosamente.');
                        this.updateStorageTabStats();
                    }
                }
            });
        }
    },

    bindAlertsActions() {
        const copyBtn = document.getElementById('modal-copy-logs-btn');
        const clearBtn = document.getElementById('modal-clear-logs-btn');
        if (copyBtn) {
            copyBtn.addEventListener('click', () => {
                const logs = (window.gajeDevLogs || []).map(l => `[${l.time}] [${l.type.toUpperCase()}] ${l.text}`).join('\n');
                if (logs) {
                    navigator.clipboard?.writeText(logs).then(() => {
                        const original = copyBtn.innerText;
                        copyBtn.innerText = '✓ Copiado';
                        setTimeout(() => { copyBtn.innerText = original; }, 2000);
                    });
                }
            });
        }
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                window.gajeDevLogs = [];
                this.updateAlertsTab();
            });
        }
    }
};
