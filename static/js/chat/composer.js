/* =============================================================================
   🧬 GAJE — static/js/chat/composer.js
   Controlador de entrada de mensajes, renderizado de turnos y visualizador de ADN.
   ============================================================================= */

window.ChatComposerController = {
    async init() {
        // 1. Cargar template parcial de starters si está vacío
        const startersEl = document.getElementById('chat-starters');
        if (startersEl && !startersEl.hasChildNodes()) {
            try {
                const url = window.GAJE_CONFIG ? window.GAJE_CONFIG.assetUrl('static/partials/chat_starters.html') : 'static/partials/chat_starters.html?v=1.7.4';
                const res = await fetch(url);
                if (res.ok) startersEl.innerHTML = await res.text();
            } catch (e) {}
        }

        // 2. Cargar template parcial del composer si está vacío
        const inputArea = document.getElementById('chat-input-area') || document.querySelector('.input-area');
        if (inputArea && !inputArea.hasChildNodes()) {
            try {
                const url = window.GAJE_CONFIG ? window.GAJE_CONFIG.assetUrl('static/partials/chat_input.html') : 'static/partials/chat_input.html?v=1.7.4';
                const res = await fetch(url);
                if (res.ok) inputArea.innerHTML = await res.text();
            } catch (e) {}
        }

        const sendBtn = document.getElementById('send-btn');
        const userInput = document.getElementById('user-input');
        const charCount = document.getElementById('char-count');

        if (sendBtn) sendBtn.addEventListener('click', () => this.sendMessage());

        const isTouchPrimary = () => Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

        if (userInput) {
            // Ajustar hint visual en dispositivos táctiles (Fase 4 #9)
            const hintEl = document.querySelector('.composer-hint');
            if (hintEl && isTouchPrimary()) {
                hintEl.innerHTML = 'Toca <span class="keycap">Enviar</span> · <span class="keycap">Enter</span> nueva línea';
            }

            userInput.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter') return;
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    this.sendMessage();
                    return;
                }
                if (!e.shiftKey && !isTouchPrimary()) {
                    e.preventDefault();
                    this.sendMessage();
                }
            });

            userInput.addEventListener('input', () => {
                // Auto-resize textarea dynamically
                userInput.style.height = 'auto';
                userInput.style.height = Math.min(userInput.scrollHeight, 160) + 'px';

                // Toggle send button disabled state based on input
                if (sendBtn) {
                    sendBtn.disabled = !userInput.value.trim().length;
                }

                // Update character counter
                if (charCount) {
                    const len = userInput.value.length;
                    charCount.textContent = `${len} car.`;
                }
            });
        }

        // Configurar botones de starters rápidos
        this.initStarters();

        // Configurar botón flotante para desplazarse al final (Scroll to Bottom)
        this.initScrollToBottom();
    },

    initScrollToBottom() {
        const chatWindow = document.getElementById('chat-window');
        const scrollBtn = document.getElementById('scroll-to-bottom-btn');
        if (!chatWindow || !scrollBtn) return;

        const updateScrollBtn = () => {
            const threshold = 120;
            const distanceToBottom = chatWindow.scrollHeight - chatWindow.scrollTop - chatWindow.clientHeight;
            const isScrolledUp = distanceToBottom > threshold;

            if (isScrolledUp) {
                scrollBtn.hidden = false;
                requestAnimationFrame(() => scrollBtn.classList.add('visible'));
            } else {
                scrollBtn.classList.remove('visible');
                setTimeout(() => {
                    if (!scrollBtn.classList.contains('visible')) scrollBtn.hidden = true;
                }, 220);
            }
        };

        chatWindow.addEventListener('scroll', updateScrollBtn, { passive: true });

        scrollBtn.addEventListener('click', () => {
            chatWindow.scrollTo({
                top: chatWindow.scrollHeight,
                behavior: 'smooth'
            });
            setTimeout(() => {
                scrollBtn.classList.remove('visible');
                scrollBtn.hidden = true;
            }, 300);
        });
    },

    initStarters() {
        const startersContainer = document.getElementById('chat-starters');
        const chatWindow = document.getElementById('chat-window');

        // Si ya existen mensajes en el chat, no mostrar las preguntas iniciales
        if (chatWindow && chatWindow.querySelectorAll('.message').length > 0) {
            this.hideStarters();
        }

        if (startersContainer) {
            startersContainer.addEventListener('click', (e) => {
                const card = e.target.closest('.starter-card, .starter-list-item');
                if (!card) return;
                e.preventDefault();
                const action = card.getAttribute('data-action');
                if (action === 'load-local-gaje') {
                    const fileInput = document.getElementById('local-flat-file-input');
                    if (fileInput) fileInput.click();
                    return;
                }
                const prompt = card.getAttribute('data-prompt');
                const userInput = document.getElementById('user-input');
                if (userInput && prompt) {
                    userInput.value = prompt;
                    userInput.dispatchEvent(new Event('input'));
                    this.sendMessage();
                }
            });
        }
    },

    hideStarters() {
        const starters = document.getElementById('chat-starters');
        if (starters) {
            starters.style.display = 'none';
        }
    },

    showStarters() {
        const starters = document.getElementById('chat-starters');
        if (starters) {
            starters.style.display = 'block';
        }
    },

    async sendMessage() {
        const userInput = document.getElementById('user-input');
        const sendBtn = document.getElementById('send-btn');
        const stopBtn = document.getElementById('stop-btn');
        const modelSelect = document.getElementById('model-select');
        const engineModeSelect = document.getElementById('engine-mode-select');
        const charCount = document.getElementById('char-count');

        if (!userInput) return;
        const text = userInput.value.trim();
        let modelValue = (modelSelect && modelSelect.value && modelSelect.value !== 'none') ? modelSelect.value : (window.ChatState?.envData?.active_model || window.ChatState?.activeModel || 'qwen2_5_0_5b.gaje');
        const engineMode = (engineModeSelect && engineModeSelect.value) ? engineModeSelect.value : (window.ChatState?.engineMode || 'native');

        if (!text) return;
        if (!modelValue) {
            modelValue = 'qwen2_5_0_5b.gaje';
        }

        // Ocultar starters al primer turno
        this.hideStarters();

        const posixNow = window.ChatUtils.getUnixTimestamp();
        this.addMessage(text, 'user', null, null, null, posixNow);
        window.ChatStorage?.pushHistory({ role: 'user', content: text, timestampPosix: posixNow });
        userInput.value = '';
        userInput.style.height = 'auto';
        if (charCount) charCount.textContent = '0 car.';
        userInput.disabled = true;
        
        // Transición fluida a botón de Stop
        if (sendBtn) sendBtn.hidden = true;
        if (stopBtn) stopBtn.hidden = false;

        if (window.ArchView && typeof window.ArchView.isLoaded === 'function' && window.ArchView.isLoaded()) {
            window.ArchView.setFlow('inference');
        }

        try {
            if (engineMode === 'wasm') {
                await window.ChatEngineController?.wasmChat(text, modelValue);
            } else {
                const ok = await window.ChatEngineController?.streamChat(text, modelValue);
                if (!ok) {
                    console.warn('[GAJE] Servidor no respondió, conmutando a Tronco Encefálico WebAssembly...');
                    window.ChatUtils?.showToast('Servidor no disponible. Conmutando a Tronco Encefálico WebAssembly...', 'info', 3000);
                    await window.ChatEngineController?.wasmChat(text, modelValue);
                }
            }
        } finally {
            userInput.disabled = false;
            if (sendBtn) {
                sendBtn.hidden = false;
                sendBtn.disabled = true;
            }
            if (stopBtn) stopBtn.hidden = true;
            userInput.focus();
        }
    },

    createBotMessage(modelName = null) {
        const modelSelect = document.getElementById('model-select');
        const mName = modelName || (modelSelect ? modelSelect.value : window.ChatState?.activeModel) || 'gaje-model';
        const shortName = mName.replace('.gaje.flat', '').replace('.flat', '').replace('.gaje', '');
        const posixNow = window.ChatUtils.getUnixTimestamp();
        const msgTime = window.ChatUtils.formatExactTime(posixNow);
        const shortTime = msgTime.includes('::') ? msgTime.split('::')[0] : msgTime;
        const isoTime = window.ChatUtils.formatUnixIso(posixNow);

        const msgDiv = document.createElement('article');
        msgDiv.className = 'message bot';
        msgDiv.setAttribute('data-time', msgTime);
        msgDiv.setAttribute('data-unix-time', posixNow.toFixed(3));
        msgDiv.setAttribute('data-model', mName);

        msgDiv.innerHTML = `
            <header class="msg-header">
                <div class="msg-author">
                    <span class="msg-avatar-icon"><svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-dna"/></svg></span>
                    <span class="msg-author-name">GAJE AI</span>
                </div>
                <time class="msg-timestamp" datetime="${isoTime}" data-unix="${posixNow.toFixed(3)}" data-tooltip="Tiempo Unix POSIX: ${posixNow.toFixed(3)}s · ${msgTime}">${shortTime}</time>
            </header>
            <section class="msg-content"></section>
            <footer class="msg-footer msg-footer-streaming">
                <div class="msg-telemetry">
                    <span class="telemetry-pill pill-timer live" data-tooltip="Segundero de inferencia en tiempo real">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-clock"/></svg>
                        <span class="timer-display">0.0s</span>
                    </span>
                    <span class="telemetry-pill pill-streaming">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-bolt"/></svg>
                        <span>Sintetizando...</span>
                    </span>
                </div>
                <div class="msg-actions">
                    <button type="button" class="msg-action-btn msg-stop-btn" data-tooltip="Detener generación" aria-label="Detener generación">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-stop"/></svg>
                    </button>
                </div>
            </footer>
        `;
        return msgDiv;
    },

    addMessage(text, type, meta = null, explicitTime = null, modelName = null, explicitPosix = null) {
        const chatWindow = document.getElementById('chat-window');
        const modelSelect = document.getElementById('model-select');
        if (!chatWindow) return;

        const posixVal = (meta && meta.timestamp_posix) || explicitPosix || window.ChatUtils.getUnixTimestamp();
        const timeStr = (meta && meta.server_time) || explicitTime || window.ChatUtils.formatExactTime(posixVal);
        const shortTime = timeStr.includes('::') ? timeStr.split('::')[0] : timeStr;

        // Los mensajes de sistema se registran en la bitácora/auditoría sin ensuciar la ventana visual del chat
        if (type === 'system') {
            if (!window.ChatState) window.ChatState = {};
            if (!window.ChatState.systemAlertsHistory) window.ChatState.systemAlertsHistory = [];
            window.ChatState.systemAlertsHistory.push(`[${timeStr}] ${text}`);
            if (window.GajeDB && typeof window.GajeDB.saveAuditLog === 'function') {
                window.GajeDB.saveAuditLog(text, 'system');
            }
            return;
        }

        const isoTime = window.ChatUtils.formatUnixIso(posixVal);
        const mName = modelName || (modelSelect ? modelSelect.value : window.ChatState?.activeModel) || 'gaje-model';

        const msgDiv = document.createElement(type === 'bot' ? 'article' : 'div');
        msgDiv.className = `message ${type}`;
        msgDiv.setAttribute('data-time', timeStr);
        msgDiv.setAttribute('data-unix-time', Number(posixVal).toFixed(3));
        msgDiv.setAttribute('data-model', mName);

        if (type === 'bot') {
            const parsedBody = window.ChatMarkdown?.parse(text) || text;
            const sourcesHtml = this.renderGmemSourcesHtml(meta);
            const footerHtml = this.renderTelemetryFooterHtml(meta, mName, text);

            msgDiv.innerHTML = `
                <header class="msg-header">
                    <div class="msg-author">
                        <span class="msg-avatar-icon"><svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-dna"/></svg></span>
                        <span class="msg-author-name">GAJE AI</span>
                    </div>
                    <time class="msg-timestamp" datetime="${isoTime}" data-unix="${Number(posixVal).toFixed(3)}" data-tooltip="Tiempo Unix POSIX: ${Number(posixVal).toFixed(3)}s · ${timeStr}">${shortTime}</time>
                </header>
                <section class="msg-content">
                    ${parsedBody}
                </section>
                ${sourcesHtml}
                ${footerHtml}
            `;

            const copyBtn = msgDiv.querySelector('.copy-btn');
            if (copyBtn) {
                copyBtn.addEventListener('click', () => {
                    window.ChatUtils.copyTextToClipboard(text, copyBtn);
                });
            }
            const rememberBtn = msgDiv.querySelector('.msg-remember-btn');
            if (rememberBtn) {
                this.bindRememberBtn(rememberBtn, text, 'documental');
            }
            const regenBtn = msgDiv.querySelector('.msg-regen-btn');
            if (regenBtn) {
                regenBtn.addEventListener('click', () => this.regenerateTurn(msgDiv));
            }
        } else if (type === 'user') {
            msgDiv.dataset.rawText = text;
            msgDiv.innerHTML = `
                <div class="user-msg-wrap">
                    <div class="msg-content user-msg-content">
                        <p>${window.ChatUtils.escapeHtml(text)}</p>
                    </div>
                    <footer class="user-msg-footer">
                        <time class="user-msg-time" datetime="${isoTime}" data-unix="${Number(posixVal).toFixed(3)}" data-tooltip="POSIX: ${Number(posixVal).toFixed(3)}s · ${timeStr}">${shortTime}</time>
                        <div class="user-msg-actions">
                            <button type="button" class="user-msg-action-btn msg-edit-btn" data-tooltip="Editar y reenviar" aria-label="Editar y reenviar">
                                <svg class="y2k-icon-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
                            </button>
                            <button type="button" class="user-msg-action-btn msg-remember-btn" data-tooltip="Recordar en .gmem" aria-label="Recordar en .gmem">
                                <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-database"/></svg>
                            </button>
                            <button type="button" class="user-msg-action-btn copy-btn" data-tooltip="Copiar prompt" aria-label="Copiar prompt">
                                <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-copy"/></svg>
                            </button>
                        </div>
                    </footer>
                </div>
            `;

            const editBtn = msgDiv.querySelector('.msg-edit-btn');
            if (editBtn) {
                editBtn.addEventListener('click', () => this.editUserTurn(text));
            }
            const copyBtn = msgDiv.querySelector('.copy-btn');
            if (copyBtn) {
                copyBtn.addEventListener('click', () => {
                    window.ChatUtils.copyTextToClipboard(text, copyBtn);
                });
            }
            const rememberBtn = msgDiv.querySelector('.msg-remember-btn');
            if (rememberBtn) {
                this.bindRememberBtn(rememberBtn, text, 'documental');
            }
        } else {
            msgDiv.innerHTML = `<div class="msg-content"><p>${window.ChatUtils.escapeHtml(text)}</p></div>`;
        }

        chatWindow.appendChild(msgDiv);
        chatWindow.scrollTop = chatWindow.scrollHeight;
    },

    editUserTurn(rawText) {
        const userInput = document.getElementById('user-input');
        if (!userInput) return;
        userInput.value = rawText || '';
        userInput.dispatchEvent(new Event('input'));
        userInput.focus();
        userInput.setSelectionRange(userInput.value.length, userInput.value.length);
    },

    regenerateTurn(botMsgEl) {
        if (!botMsgEl || window.ChatState?.isGenerating) return;
        let prev = botMsgEl.previousElementSibling;
        while (prev && !prev.classList.contains('user')) {
            prev = prev.previousElementSibling;
        }
        const promptText = prev?.dataset?.rawText || prev?.querySelector('.user-msg-content')?.innerText?.trim() || '';
        if (!promptText) {
            window.ChatUtils?.showToast('No se encontró un turno previo del usuario para regenerar.', 'warning', 2500);
            return;
        }
        botMsgEl.remove();
        if (prev) prev.remove();
        this.editUserTurn(promptText);
        this.sendMessage();
    },

    bindRememberBtn(btn, rawText, niche = 'documental') {
        if (!btn) return;
        btn.addEventListener('click', async () => {
            if (!window.ChatSidebarController || typeof window.ChatSidebarController.saveFactDirect !== 'function') return;
            const ok = await window.ChatSidebarController.saveFactDirect(rawText, niche);
            if (ok) {
                btn.dataset.remembered = 'true';
                btn.classList.add('remembered');
                btn.setAttribute('data-tooltip', 'Guardado en .gmem ✓');
            }
        });
    },

    renderGmemSourcesHtml(meta) {
        if (!meta) return '';
        const rawList = [];
        if (meta.memory && Array.isArray(meta.memory.retrieved_facts)) {
            meta.memory.retrieved_facts.forEach((f) => rawList.push(f));
        } else if (Array.isArray(meta.rag_injected)) {
            meta.rag_injected.forEach((f) => rawList.push(f));
        }
        const facts = rawList
            .map((item) => {
                if (typeof item === 'string') return { text: item, niche: null, similarity: null };
                if (item && typeof item === 'object') {
                    return {
                        text: item.text || item.content || '',
                        niche: item.niche || null,
                        similarity: typeof item.similarity === 'number' ? item.similarity : null
                    };
                }
                return null;
            })
            .filter((item) => item && item.text && item.text.trim().length > 0);

        if (!facts.length) return '';

        const esc = (s) => (window.ChatUtils?.escapeHtml ? window.ChatUtils.escapeHtml(s) : String(s));
        const latVal = meta.memory && typeof meta.memory.latency_ms === 'number'
            ? ` · ${meta.memory.latency_ms.toFixed(2)} ms`
            : '';
        const label = facts.length === 1 ? '1 recuerdo .gmem aplicado' : `${facts.length} recuerdos .gmem aplicados`;
        const itemsHtml = facts.map((f) => {
            const nicheTag = f.niche ? `<span class="gmem-source-niche">${esc(f.niche)}</span>` : '';
            const simTag = f.similarity !== null ? `<span class="gmem-source-sim">${(f.similarity * 100).toFixed(0)}%</span>` : '';
            return `<li class="gmem-source-item">${nicheTag}<span class="gmem-source-text">${esc(f.text)}</span>${simTag}</li>`;
        }).join('');

        return `
            <details class="gmem-sources-disclosure">
                <summary class="gmem-sources-summary">
                    <svg class="y2k-icon-inline" aria-hidden="true"><use href="static/icons/y2k/sprite.svg#i-database"/></svg>
                    <span>${label}${latVal}</span>
                </summary>
                <ul class="gmem-sources-list">${itemsHtml}</ul>
            </details>
        `;
    },

    renderTelemetryFooterHtml(meta, mName, fullText, latencyOverride = null) {
        let pillsHtml = '';
        const latencyMs = (meta && meta.latency_ms) ? meta.latency_ms : null;
        let formattedSec = null;
        if (typeof latencyMs === 'number' && latencyMs > 0) {
            formattedSec = (latencyMs / 1000).toFixed(2) + 's';
        } else if (latencyOverride) {
            formattedSec = latencyOverride;
        } else {
            formattedSec = '0.00s';
        }
        const clockFormatted = window.ChatUtils.formatLatency(latencyMs);

        // 1. Segundero de Inferencia (Tiempo total)
        pillsHtml += `<span class="telemetry-pill pill-timer pill-latency" data-tooltip="Tiempo de Inferencia: ${clockFormatted}"><svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-clock"/></svg> <span class="timer-display">${formattedSec}</span></span>`;

        if (meta) {
            // 2. Velocidad de Generación (tok/s) y TTFT
            const tokSec = meta.tokens_per_second || meta.tokens_sec || (meta.decode_tokens_sec ? `${meta.decode_tokens_sec}` : null);
            if (tokSec) {
                pillsHtml += `<span class="telemetry-pill pill-speed" data-tooltip="Velocidad de Generación"><svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-bolt"/></svg> <span>${tokSec} tok/s</span></span>`;
            }
            if (typeof meta.ttft_ms === 'number' && meta.ttft_ms > 0) {
                pillsHtml += `<span class="telemetry-pill pill-ttft" data-tooltip="Time To First Token"><span>TTFT ${Math.round(meta.ttft_ms)}ms</span></span>`;
            }
            if (typeof meta.completion_tokens === 'number' && meta.completion_tokens > 0) {
                pillsHtml += `<span class="telemetry-pill pill-tokens" data-tooltip="Tokens generados"><span>${meta.completion_tokens} tok</span></span>`;
            }
            // 3. Ratio de Compresión Semántica
            const ratio = meta.compression_ratio || (meta.ratio ? `${meta.ratio}x` : null);
            if (ratio) {
                pillsHtml += `<span class="telemetry-pill pill-compression" data-tooltip="Ratio de Compresión Semántica"><svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-dna"/></svg> <span>${ratio}</span></span>`;
            }
            // 4. Memoria Island .gmem
            if (meta.island_retrieval_ms) {
                pillsHtml += `<span class="telemetry-pill pill-memory" data-tooltip="Latencia de Memoria .gmem"><svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-island"/></svg> <span>${meta.island_retrieval_ms}ms</span></span>`;
            }
            // 5. Perplejidad PPL
            if (meta.ppl) {
                pillsHtml += `<span class="telemetry-pill pill-ppl" data-tooltip="Perplejidad Semántica"><span>PPL ${meta.ppl.toFixed(2)}</span></span>`;
            }
        }

        return `
            <footer class="msg-footer">
                <div class="msg-telemetry">
                    ${pillsHtml}
                </div>
                <div class="msg-actions">
                    <button type="button" class="msg-action-btn msg-regen-btn" data-tooltip="Regenerar respuesta" aria-label="Regenerar respuesta">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-refresh"/></svg>
                    </button>
                    <button type="button" class="msg-action-btn msg-remember-btn" data-tooltip="Recordar en .gmem" aria-label="Recordar en .gmem">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-database"/></svg>
                    </button>
                    <button type="button" class="msg-action-btn copy-btn" data-tooltip="Copiar respuesta" aria-label="Copiar respuesta">
                        <svg class="y2k-icon-inline"><use href="static/icons/y2k/sprite.svg#i-copy"/></svg>
                    </button>
                </div>
            </footer>
        `;
    },

    addMetaTo(msgEl, elapsed, prefix = '', fullText = '', modelName = '', metrics = null) {
        const mName = modelName || msgEl.getAttribute('data-model') || '';
        const latencyText = window.ChatUtils.formatLatency(metrics && metrics.latency_ms ? metrics.latency_ms : elapsed);
        const finalLatency = prefix ? `${latencyText} (${prefix})` : latencyText;

        // Almacenar métricas y telemetría forense en el elemento DOM para bitácora y auditoría
        if (metrics) {
            msgEl._metrics = metrics;
            try {
                if (Array.isArray(metrics.rag_injected) && metrics.rag_injected.length > 0) {
                    msgEl.dataset.ragInjected = JSON.stringify(metrics.rag_injected);
                }
                if (metrics.raw_prompt) {
                    msgEl.dataset.rawPrompt = metrics.raw_prompt;
                }
                if (metrics.effective_temp !== undefined) {
                    msgEl.dataset.effectiveTemp = String(metrics.effective_temp);
                }
            } catch (_) {}
        }

        // Si el backend envió la hora exacta del servidor Linux, actualizar el timestamp en header
        if (metrics && metrics.server_time) {
            const timeEl = msgEl.querySelector('.msg-timestamp');
            const st = metrics.server_time;
            const shortSt = st.includes('::') ? st.split('::')[0] : st;
            if (timeEl) {
                timeEl.textContent = shortSt;
                timeEl.setAttribute('data-tooltip', `Tiempo Servidor: ${st}`);
            }
        }

        // Remover footer y chip de fuentes previos si existieran
        const existingSources = msgEl.querySelector('.gmem-sources-disclosure');
        if (existingSources) existingSources.remove();
        const existingFooter = msgEl.querySelector('.msg-footer, .message-meta');
        if (existingFooter) existingFooter.remove();

        const sourcesHtml = this.renderGmemSourcesHtml(metrics);
        if (sourcesHtml) {
            const srcWrap = document.createElement('div');
            srcWrap.innerHTML = sourcesHtml;
            if (srcWrap.firstElementChild) msgEl.appendChild(srcWrap.firstElementChild);
        }

        const tempContainer = document.createElement('div');
        tempContainer.innerHTML = this.renderTelemetryFooterHtml(metrics, mName, fullText, finalLatency);
        const footerEl = tempContainer.firstElementChild;

        const copyBtn = footerEl.querySelector('.copy-btn');
        if (copyBtn) {
            copyBtn.addEventListener('click', () => {
                const textToCopy = fullText || msgEl.innerText;
                window.ChatUtils.copyTextToClipboard(textToCopy, copyBtn);
            });
        }
        const rememberBtn = footerEl.querySelector('.msg-remember-btn');
        if (rememberBtn) {
            this.bindRememberBtn(rememberBtn, fullText || msgEl.innerText, 'documental');
        }
        const regenBtn = footerEl.querySelector('.msg-regen-btn');
        if (regenBtn) {
            regenBtn.addEventListener('click', () => this.regenerateTurn(msgEl));
        }
        msgEl.appendChild(footerEl);
    },

    updateMetrics(metrics) {
        if (!metrics) return;
        const setTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.innerText = val;
        };

        if (metrics.latency_ms) setTxt('latency-val', `${metrics.latency_ms.toFixed(2)} ms`);
        if (metrics.compression_ratio) setTxt('ratio-val', metrics.compression_ratio);
        if (metrics.bpc) setTxt('bpc-val', metrics.bpc.toFixed(2));
        if (metrics.ppl) setTxt('ppl-val', metrics.ppl.toFixed(2));

        if (metrics.latency_ms) setTxt('modal-latency-val', `${metrics.latency_ms.toFixed(2)} ms`);
        if (metrics.compression_ratio) setTxt('modal-ratio-val', metrics.compression_ratio);
        if (metrics.bpc) setTxt('modal-bpc-val', metrics.bpc.toFixed(2));
        if (metrics.ppl) setTxt('modal-ppl-val', metrics.ppl.toFixed(2));
    },

    updateDNA(strand) {
        if (!strand) return;
        const targets = [
            document.getElementById('dna-strand'),
            document.getElementById('modal-dna-strand')
        ];
        targets.forEach(container => {
            if (!container) return;
            container.innerHTML = '';
            strand.split('').forEach(base => {
                const span = document.createElement('span');
                span.className = `base ${base.toLowerCase()}`;
                span.innerText = base;
                container.appendChild(span);
            });
        });
    }
};
