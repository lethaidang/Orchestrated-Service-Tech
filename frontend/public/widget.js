/* Generated from frontend/widget/widget.ts; do not edit directly. */
(function() {
	// frontend/src/shared/lib/errors.ts
	var errorMessage = (error) => error instanceof Error ? error.message : String(error);
	// frontend/src/shared/lib/media.ts
	var matches = (query) => window.matchMedia(query).matches;
	var prefersReducedMotion = () => matches("(prefers-reduced-motion: reduce)");
	// frontend/src/features/composer/recordVoice.ts
	var MIN_MS = 1e3;
	var MAX_MS = 3e5;
	var MIME_TYPES = [
		"audio/webm;codecs=opus",
		"audio/ogg;codecs=opus",
		"audio/mp4"
	];
	function microphoneErrorMessage(error) {
		const name = error instanceof DOMException ? error.name : "";
		if (name === "NotAllowedError") return "Trình duyệt đang chặn micro. Bấm vào ổ khoá cạnh thanh địa chỉ để mở.";
		if (name === "NotFoundError") return "Không tìm thấy micro trên máy này.";
		return `Không mở được micro: ${errorMessage(error)}`;
	}
	/** Đo âm lượng để vẽ sóng. Trình duyệt không đo được thì vẫn ghi bình thường. */
	function createLevelMeter(stream) {
		try {
			const context = new AudioContext();
			const analyser = context.createAnalyser();
			analyser.fftSize = 1024;
			const samples = new Float32Array(analyser.fftSize);
			context.createMediaStreamSource(stream).connect(analyser);
			return {
				read() {
					analyser.getFloatTimeDomainData(samples);
					const energy = samples.reduce((sum, sample) => sum + sample * sample, 0);
					return Math.min(1, Math.sqrt(energy / samples.length) * 5);
				},
				close: () => void context.close().catch(() => void 0)
			};
		} catch {
			return {
				read: () => 0,
				close: () => void 0
			};
		}
	}
	function recordVoice(handlers) {
		const chunks = [];
		let recorder;
		let cleanUp = () => {};
		let startedAt = 0;
		let stoppedAt = 0;
		let hasEnded = false;
		const end = () => {
			if (hasEnded) return;
			hasEnded = true;
			cleanUp();
			handlers.onEnd();
		};
		const handleStop = () => {
			if (hasEnded) return;
			const wasInterrupted = !stoppedAt;
			const elapsed = (stoppedAt || Date.now()) - startedAt;
			end();
			if (elapsed < MIN_MS || !chunks.length) return handlers.onError(wasInterrupted ? "Micro bị ngắt, chưa ghi được gì." : "Bản ghi ngắn hơn 1 giây nên chưa gửi.");
			handlers.onRecorded({
				blob: new Blob(chunks, { type: recorder.mimeType || "audio/webm" }),
				seconds: Math.round(elapsed / 1e3),
				wasInterrupted
			});
		};
		const finish = () => {
			if (!recorder || stoppedAt) return;
			stoppedAt = Date.now();
			recorder.stop();
		};
		const start = async () => {
			let stream;
			try {
				stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			} catch (error) {
				if (!hasEnded) handlers.onError(microphoneErrorMessage(error));
				return end();
			}
			const releaseMicrophone = () => stream.getTracks().forEach((track) => track.stop());
			if (hasEnded) return releaseMicrophone();
			cleanUp = releaseMicrophone;
			try {
				const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
				recorder = new MediaRecorder(stream, mimeType ? { mimeType } : void 0);
				recorder.ondataavailable = ({ data }) => data.size && chunks.push(data);
				recorder.onstop = handleStop;
				recorder.start();
			} catch (error) {
				end();
				return handlers.onError(`Không ghi âm được: ${errorMessage(error)}`);
			}
			startedAt = Date.now();
			const meter = createLevelMeter(stream);
			const timer = setInterval(() => {
				const elapsed = Date.now() - startedAt;
				handlers.onLevel(meter.read(), elapsed);
				if (elapsed >= MAX_MS) finish();
			}, prefersReducedMotion() ? 500 : 80);
			cleanUp = () => {
				clearInterval(timer);
				meter.close();
				if (recorder.state !== "inactive") recorder.stop();
				releaseMicrophone();
			};
			handlers.onReady();
		};
		start();
		return {
			finish,
			cancel: end
		};
	}
	// frontend/src/shared/lib/format.ts
	function formatDuration(totalSeconds) {
		const seconds = Math.max(0, Math.floor(totalSeconds));
		return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
	}
	// frontend/widget/widget.ts
	var script = document.currentScript;
	var key = script?.dataset.key || "";
	var base = script?.src ? new URL(script.src).origin : "";
	var api = base + "/api/v1";
	var absMedia = (url) => url.startsWith("/media/") ? base + url : url;
	var mode = script?.dataset.mode || "floating";
	var target = script?.dataset.target ? document.querySelector(script.dataset.target) : null;
	var inline = mode === "inline" && !!target;
	var fill = inline && script?.dataset.fill === "1";
	var host = document.createElement("div");
	host.className = (inline ? "hostia-inline" : "hostia-floating") + (fill ? " fill" : "");
	(inline ? target : document.body).append(host);
	var shadow = host.attachShadow({ mode: "open" });
	var colors = `:host{display:block;width:100%;--night:#102868;--primary:#2454b4;--primary-2:#306cd8;--primary-hover:#1848a8;--tint:#e9f0fb;--background:#f5f6f8;--surface:#fff;--border:#e1e5ea;--text:#15233a;--muted:#4a586b;--accent:#2454b4;--success:#0b6b38;--success-bg:#e6f6ed;--warning:#8a4b06;--warning-bg:#fff4e0;--danger:#a12a2a;--danger-bg:#fdeeec;font:14px/1.5 "Be Vietnam Pro",system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--text)}
*{box-sizing:border-box}button,input{font:inherit}
button{cursor:pointer;border:0;border-radius:10px;padding:10px 14px;background:var(--accent);color:#ffffff;font-weight:600;transition:background .15s,opacity .15s}
button:hover:not(:disabled){background:var(--primary-hover)}button:disabled{opacity:.55;cursor:progress}
:focus-visible{outline:2px solid var(--primary-2);outline-offset:2px}
.launcher{position:fixed;right:24px;bottom:24px;width:60px;height:60px;border-radius:50%;background:var(--primary);color:#fff;font-size:25px;box-shadow:0 8px 25px #0003;z-index:2147483647}.launcher:hover:not(:disabled){background:var(--primary-hover)}
.panel{position:fixed;right:24px;bottom:96px;width:380px;height:560px;background:var(--background);border:1px solid var(--border);border-radius:16px;box-shadow:0 18px 60px #0003;display:none;overflow:hidden;z-index:2147483647}
.panel.open{display:flex;flex-direction:column}
.panel.inline{position:relative;inset:auto;width:min(760px,100%);height:620px;max-width:100%;margin:0 auto;display:flex;flex-direction:column;border-radius:16px;z-index:auto;box-shadow:0 14px 36px #123d4514}
.head{display:flex;align-items:center;gap:10px;padding:13px 18px;background:var(--night);border-bottom:2px solid #ffd060;color:#fff;font-weight:700}
.head small{display:block;color:#cfe6f7;font-size:12px;font-weight:500}
.head .close{margin-left:auto;width:32px;height:32px;padding:0;border-radius:8px;background:transparent;color:#dceefa;font-size:16px;line-height:1}
.head .close:hover{background:#ffffff1f}
.dot{flex:none;width:9px;height:9px;border-radius:50%;background:#3ca83c;box-shadow:0 0 0 3px #3ca83c40}
.scroll{flex:1;min-height:0;overflow:auto;padding:16px}
.scroll::-webkit-scrollbar{width:6px}
.scroll::-webkit-scrollbar-thumb{border-radius:99px;background:#0f2a3029}
.msg{margin:0 0 10px;padding:10px 13px;border:1px solid var(--border);border-radius:14px;border-top-left-radius:4px;background:var(--surface);max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 1px 2px #0f2a300d;animation:msgIn .18s ease-out both}
@keyframes msgIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
.user{margin-left:auto;border-color:#c9d7ee;border-radius:14px;border-top-right-radius:4px;background:var(--tint)}
.retry{display:inline-block;margin:8px 0 0 8px;padding:5px 9px;border:1px solid var(--border);background:var(--surface);color:var(--primary);font-size:12px}.typing{display:flex;gap:4px;width:max-content;padding:13px 15px}
.typing i{width:7px;height:7px;border-radius:50%;background:#9fb4c8;animation:blink 1.2s infinite both}.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.quick{display:flex;flex-wrap:wrap;gap:7px;margin:-2px 0 12px}
.quick button{padding:7px 12px;border:1px solid var(--border);border-radius:99px;background:var(--surface);color:var(--primary-2);font-size:13px}
.quick button:hover:not(:disabled){background:var(--tint)}
.payment,.confirmed{min-width:0;overflow-wrap:anywhere;margin-bottom:10px;padding:14px;border:1px solid var(--border);border-radius:14px;background:var(--surface);box-shadow:0 1px 3px #0f2a300f}
.payment{display:grid;gap:6px;justify-items:start}.payment b{font-size:15px}.payment p{margin:0}
.payment img:not(.attachment){padding:8px;border:1px solid var(--border);border-radius:12px;background:#fff}
.confirmed{border-color:#bfe6d0;background:var(--success-bg)}.confirmed h3{margin:0 0 4px;color:var(--success);font-size:16px}.confirmed p{margin:4px 0 0}
.ticket{overflow:hidden;max-width:300px;margin-bottom:12px;padding-bottom:10px;border:1px solid #ffd9a0;border-radius:16px;background:#fffaf0;box-shadow:0 6px 16px #7a3d0024}
.ticket-top{display:grid;justify-items:center;gap:6px;margin-bottom:10px;padding:14px 12px 16px;border-bottom:2px dashed #ffd9a0;background:#17694a;color:#fff}
.ticket-top i{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#fff;color:#1a7a38;font-style:normal;font-weight:800}
.ticket-top span{padding:3px 14px;border-radius:99px;background:#ffd166;color:#4a2400;font-weight:800;letter-spacing:.06em}
.ticket p{display:flex;justify-content:space-between;gap:12px;margin:0;padding:4px 14px;font-size:13px}.ticket p span{flex:none;color:#7a4a14}.ticket p b{min-width:0;overflow-wrap:anywhere;text-align:right}
.attachment{display:block;max-width:100%;height:auto;margin-top:8px;border-radius:10px}.attachment.payment-card{width:min(220px,100%);aspect-ratio:560/640;object-fit:contain}.attachment.qr-fallback{width:150px;height:150px}
.attachment-audio{display:block;width:240px;max-width:100%;height:40px;margin-top:6px}
.attachment-link{display:block;color:var(--primary-2);overflow-wrap:anywhere}
.payment img{max-width:100%;height:auto}
.muted{color:var(--muted);font-size:12px}
.foot{display:flex;padding:11px 12px;border-top:1px solid var(--border);gap:8px;background:var(--surface)}
.foot input{min-width:0;flex:1;border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--background);color:var(--text)}
@media(pointer:coarse){.foot input{font-size:16px}}.foot input:focus{outline:0;border-color:var(--primary-2);background:#fff;box-shadow:0 0 0 3px #306cd829}
.count{margin-bottom:10px;padding:9px 12px;border:1px solid #f3d19c;border-radius:10px;background:var(--warning-bg);color:var(--warning);font-weight:700}
@media(max-width:480px){.panel{inset:0;width:100vw;height:100dvh;border-radius:0}.panel.inline{inset:auto;width:100%;height:80vh;min-height:460px;border-radius:12px}.launcher{right:16px;bottom:16px}}
@media(prefers-reduced-motion:reduce){.typing i,.msg{animation:none}}
.msg{position:relative}.msg.reacted{margin-bottom:20px}
.rx{position:absolute;right:8px;bottom:-14px;display:flex;gap:2px;padding:0 5px;border:1px solid var(--border);border-radius:99px;background:#fff;font-size:13px;line-height:22px;box-shadow:0 1px 3px #0f2a3026}.user .rx{right:auto;left:8px}
.rbtn{position:absolute;top:50%;right:-32px;width:26px;height:26px;padding:0;border:1px solid var(--border);border-radius:50%;background:#fff;color:var(--muted);font-size:15px;line-height:1;opacity:0;transform:translateY(-50%);transition:opacity .12s}.user .rbtn{right:auto;left:-32px}
.rbtn:hover:not(:disabled){background:var(--tint)}.msg:hover .rbtn,.rbtn:focus-visible,.rbtn.open{opacity:1}@media(hover:none){.rbtn{opacity:.75}}
.rbar{position:absolute;z-index:3;bottom:calc(100% + 4px);left:0;display:flex;gap:2px;padding:4px 6px;border:1px solid var(--border);border-radius:99px;background:#fff;box-shadow:0 6px 18px #0f2a3029}.user .rbar{left:auto;right:0}.rbar.down{top:calc(100% + 4px);bottom:auto}
.rbar button{width:34px;height:34px;padding:0;border-radius:50%;background:transparent;font-size:21px;line-height:1;transition:transform .12s}.rbar button:hover:not(:disabled){background:var(--tint);transform:scale(1.2)}.rbar button.on{background:var(--tint)}
:host(.fill){height:100%}.panel.inline.fill{width:100%;height:100%;min-height:0;margin:0;border:0;border-radius:0;box-shadow:none}.fill .scroll{overscroll-behavior:contain}
/* kiểu Messenger / Zalo: ảnh đại diện tròn của quán cạnh tin quán (chỉ ở tin cuối mỗi chuỗi), tin khách xanh bên phải, tin liền nhau xếp sát */
.hav{position:relative;flex:none;width:38px;height:38px;border-radius:50%;background:#fff url(/brand/chatos-icon.png) center/cover}.hav .dot{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border:2px solid #102868;box-shadow:none}
.scroll .msg{width:fit-content;border:0;border-radius:18px;box-shadow:0 1px 2px #0f2a3014}
.scroll .msg:not(.user){margin-left:36px;background:#fff}
.scroll .msg:not(.user)::before{content:"";position:absolute;left:-36px;bottom:0;width:28px;height:28px;border-radius:50%;background:#fff url(/brand/chatos-icon.png) center/cover;box-shadow:0 1px 3px #0f2a3026}
.scroll .msg:not(.user):has(+ .msg:not(.user))::before{visibility:hidden}
.scroll .msg:not(.reacted):has(+ .msg:not(.user)):not(.user),.scroll .msg.user:not(.reacted):has(+ .msg.user){margin-bottom:3px}
.scroll .msg.user{background:var(--primary);color:#fff}.user .muted{color:#dbe6fb}.user .attachment-link{color:#fff;text-decoration:underline}
/* gửi ảnh, tin thoại: ảnh hiện nguyên, không có nền bong bóng bao quanh */
.scroll .msg.pic{padding:0;background:none;box-shadow:none}.msg.pic .attachment{width:auto;max-height:320px;margin:0;border-radius:16px}.msg.sending{opacity:.6}
.foot[hidden],.tray[hidden]{display:none}.foot .ic{flex:none;display:grid;place-items:center;width:42px;height:42px;padding:0;border:1px solid var(--border);background:var(--surface);color:var(--muted)}
.foot .ic:hover:not(:disabled){border-color:var(--primary-2);background:var(--tint);color:var(--primary)}.ic svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.tray{display:flex;gap:8px;overflow-x:auto;padding:10px 12px 2px;border-top:1px solid var(--border);background:var(--surface)}.tray+.foot,.tray+.foot+.foot{border-top:0}.tray[hidden]+.foot,.tray[hidden]+.foot+.foot{border-top:1px solid var(--border)}
.tray span{position:relative;flex:none}.tray img{display:block;width:64px;height:64px;border:1px solid var(--border);border-radius:10px;object-fit:cover}
.tray button{position:absolute;top:3px;right:3px;width:24px;height:24px;padding:0;border-radius:50%;background:var(--night);font-size:12px;line-height:1}
.rec{align-items:center}.rec .ic{border-color:var(--danger-bg);background:var(--danger-bg);color:var(--danger)}.rec time{flex:none;min-width:36px;font-variant-numeric:tabular-nums;font-weight:600}
.rec .level{flex:1;min-width:0;height:10px;border:1px solid var(--border);border-radius:99px;background:var(--background);overflow:hidden}.rec .level i{display:block;width:0;height:100%;background:var(--primary-2)}`;
	var icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
	var ICON_IMAGE = icon("M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3.5 17.5l4.8-4.8a1.5 1.5 0 0 1 2.1 0l6.8 6.8M14.5 16.5l1.8-1.8a1.5 1.5 0 0 1 2.1 0l2.4 2.4M15.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z");
	var ICON_MIC = icon("M12 3a3 3 0 0 1 3 3v5.5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6");
	var ICON_TRASH = icon("M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.3 11v5M13.7 11v5");
	var IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/gif";
	shadow.innerHTML = `<style>${colors}</style>${inline ? "" : `<button class="launcher" aria-label="Mở chat">✉</button>`}<section class="panel ${inline ? "inline open" : ""}${fill ? " fill" : ""}"><header class="head"><span class="hav" aria-hidden="true"><i class="dot"></i></span><div>ChatOS Bistro · Đặt món & đặt bàn<small>Thường trả lời ngay</small></div>${inline ? "" : `<button type="button" class="close" aria-label="Đóng chat">✕</button>`}</header><div class="scroll" aria-live="polite"></div><div class="tray" aria-label="Ảnh sẽ gửi" hidden></div><form class="foot"><button type="button" class="ic pick" title="Gửi ảnh" aria-label="Gửi ảnh">${ICON_IMAGE}</button><button type="button" class="ic mic" title="Ghi âm tin nhắn thoại" aria-label="Ghi âm tin nhắn thoại">${ICON_MIC}</button><input class="text" placeholder="Nhắn tin…" aria-label="Tin nhắn"><button>Gửi</button><input class="files" type="file" multiple hidden accept="${IMAGE_TYPES}"></form><div class="foot rec" role="group" aria-label="Đang ghi âm" hidden><button type="button" class="ic cancel" title="Huỷ ghi âm (Esc)" aria-label="Huỷ ghi âm">${ICON_TRASH}</button><time>0:00</time><div class="level" aria-hidden="true"><i></i></div><button type="button" class="done" aria-label="Gửi tin nhắn thoại">Gửi</button></div></section>`;
	var q = (s) => shadow.querySelector(s);
	var panel = q(".panel");
	var scroll = q(".scroll");
	var input = q(".foot .text");
	var conversationStorageKey = `hostia_conversation:${key}`;
	var externalStorageKey = `hostia_external:${key}`;
	var pendingStorageKey = `hostia_pending:${key}`;
	var conversation = "";
	var state = "greeting";
	var lastMessageId = 0;
	var sendQueue = Promise.resolve();
	try {
		conversation = localStorage.getItem(conversationStorageKey) || "";
	} catch {}
	function save() {
		try {
			localStorage.setItem(conversationStorageKey, conversation);
		} catch {}
	}
	function add(text, cls = "") {
		const n = el("div", "msg " + cls);
		richText(n, text.trim());
		scroll.append(n);
		scroll.scrollTop = scroll.scrollHeight;
		return n;
	}
	function richText(n, text) {
		text.split(/\*\*(.+?)\*\*/g).forEach((part, i) => {
			if (part) n.append(i % 2 ? el("b", "", part) : document.createTextNode(part));
		});
	}
	function el(tag, cls, text = "") {
		const n = document.createElement(tag);
		n.className = cls;
		n.textContent = text;
		return n;
	}
	function renderAttachment(parent, a) {
		if (a?.type === "payment" || a?.action === "DISPLAY_PAYMENT") {
			const card = el("article", "payment");
			card.append(el("b", "", "Thanh toán đơn"));
			if (a.amount) card.append(el("p", "", `${Number(a.amount).toLocaleString("vi-VN")} ₫ · ${a.description || ""}`));
			if (a.image_url) {
				const link = el("a", "attachment-link", "Xem thẻ thanh toán");
				link.href = absMedia(a.image_url);
				link.target = "_blank";
				link.rel = "noopener noreferrer";
				const im = document.createElement("img");
				im.src = absMedia(a.image_url);
				im.alt = "Thẻ thanh toán";
				im.className = "attachment payment-card";
				link.append(im);
				card.append(link);
			} else if (a.qr_data_url) {
				const im = document.createElement("img");
				im.src = a.qr_data_url;
				im.alt = "Mã QR thanh toán";
				im.className = "attachment qr-fallback";
				card.append(im);
			}
			parent.append(card);
			return;
		}
		const raw = String(a?.url || a?.image_url || "");
		if (!raw || !raw.startsWith("/media/") && !/^https:\/\//i.test(raw)) return;
		const url = absMedia(raw);
		if (a?.type === "audio" || String(a?.mime || "").startsWith("audio/")) {
			const au = document.createElement("audio");
			au.controls = true;
			au.preload = "metadata";
			au.src = url;
			au.className = "attachment-audio";
			parent.append(au);
			return;
		}
		const link = el("a", "attachment-link", a.name || "Mở tệp");
		link.href = url;
		link.target = "_blank";
		link.rel = "noopener noreferrer";
		if (String(a.mime || "").startsWith("image/")) {
			const im = document.createElement("img");
			im.src = url;
			im.alt = a.name || "Hình ảnh";
			im.className = "attachment";
			link.textContent = "";
			link.append(im);
		}
		parent.append(link);
	}
	var shown = /* @__PURE__ */ new Map();
	var renderedActions = /* @__PURE__ */ new Set();
	var changedAfter = (/* @__PURE__ */ new Date(0)).toISOString();
	var data = /* @__PURE__ */ new Map();
	function fillMessage(box, message) {
		data.set(Number(message.id), message);
		box.replaceChildren();
		box.classList.remove("reacted");
		if (message.recalled_at) {
			box.append(el("i", "muted", "Tin nhắn đã được thu hồi"));
			return;
		}
		richText(box, String(message.content || ""));
		const files = message.attachments || [];
		for (const a of files) renderAttachment(box, a);
		box.classList.toggle("pic", !message.content && files.length > 0 && files.every((a) => a.type === "image"));
		if (message.edited_at) box.append(el("div", "muted", "Đã chỉnh sửa"));
		addReactions(box, message);
	}
	var REACTIONS = [
		"❤️",
		"😆",
		"😮",
		"😢",
		"😠",
		"👍"
	];
	function addReactions(box, m) {
		if (!m.id) return;
		const mine = m.guest_reaction || null;
		if (mine || m.reaction) {
			box.classList.add("reacted");
			const rx = el("div", "rx");
			if (m.reaction) rx.append(Object.assign(el("span", "", m.reaction), { title: "Quán thả cảm xúc" }));
			if (mine) rx.append(Object.assign(el("span", "", mine), { title: "Bạn thả cảm xúc" }));
			box.append(rx);
		}
		const btn = el("button", "rbtn", "☺");
		btn.type = "button";
		btn.title = "Thả cảm xúc";
		btn.setAttribute("aria-label", "Thả cảm xúc");
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const open = box.querySelector(".rbar");
			closeBars();
			if (open) return;
			const bar = el("div", "rbar");
			for (const e of REACTIONS) {
				const b = el("button", e === mine ? "on" : "", e);
				b.type = "button";
				b.setAttribute("aria-label", (e === mine ? "Bỏ cảm xúc " : "Thả cảm xúc ") + e);
				b.addEventListener("click", (e2) => {
					e2.stopPropagation();
					closeBars();
					react(box, m, e === mine ? null : e);
				});
				bar.append(b);
			}
			box.append(bar);
			btn.classList.add("open");
			if (bar.getBoundingClientRect().top < scroll.getBoundingClientRect().top) bar.classList.add("down");
		});
		box.append(btn);
	}
	var KEYS = [
		"content",
		"recalled_at",
		"edited_at",
		"reaction",
		"guest_reaction",
		"assistant_action"
	];
	var changed = (a, b) => !a || KEYS.some((k) => (a[k] ?? null) !== (b[k] ?? null)) || (a.attachments || []).length !== (b.attachments || []).length;
	function closeBars() {
		for (const b of shadow.querySelectorAll(".rbar")) b.remove();
		for (const b of shadow.querySelectorAll(".rbtn.open")) b.classList.remove("open");
	}
	shadow.addEventListener("click", () => closeBars());
	async function react(box, m, emoji) {
		try {
			const r = await apiCall("/chat/messages/" + encodeURIComponent(m.id) + "/reaction", {
				conversation_id: conversation,
				external_user_id: getExternal(),
				emoji
			});
			fillMessage(box, {
				...data.get(Number(m.id)) || m,
				...r
			});
		} catch {}
	}
	function followImages(box) {
		for (const img of box.querySelectorAll("img")) img.addEventListener("load", () => scroll.scrollTop = scroll.scrollHeight);
	}
	function addStoredMessage(message) {
		const box = el("div", "msg " + (message.role === "guest" ? "user" : ""));
		fillMessage(box, message);
		shown.set(Number(message.id), box);
		followImages(box);
		scroll.append(box);
		scroll.scrollTop = scroll.scrollHeight;
	}
	var historyLoaded = false;
	async function pollMessages() {
		if (!conversation || !host.isConnected) return;
		try {
			const rows = await apiCall(`/chat/messages?conversation_id=${encodeURIComponent(conversation)}&external_user_id=${encodeURIComponent(getExternal())}&after=${lastMessageId}&changed_after=${encodeURIComponent(changedAfter)}${historyLoaded ? "" : "&history=1"}`, void 0, 15e3);
			for (const m of rows) {
				if (m.changed_at && m.changed_at > changedAfter) changedAfter = m.changed_at;
				const old = shown.get(Number(m.id));
				if (old) {
					if (changed(data.get(Number(m.id)), m)) fillMessage(old, m);
				} else if (m.role !== "guest" || !historyLoaded) addStoredMessage(m);
				if (m.role !== "guest") lastMessageId = Math.max(lastMessageId, Number(m.id));
				renderAssistantAction(m);
			}
			historyLoaded = true;
			pollFails = 0;
		} catch (e) {
			pollFails++;
			pollSkip = Math.min(2 ** pollFails - 1, 11);
			if (e?.status === 404) {
				conversation = "";
				lastMessageId = 0;
				save();
			}
		}
	}
	var pollBusy = false;
	var pollFails = 0;
	var pollSkip = 0;
	function pollTick(force = false) {
		if (pollBusy || !force && document.hidden) return;
		if (!force && pollSkip > 0) {
			pollSkip--;
			return;
		}
		pollBusy = true;
		pollMessages().finally(() => pollBusy = false);
	}
	setInterval(() => pollTick(), 2500);
	setTimeout(() => pollTick(true), 300);
	document.addEventListener("visibilitychange", () => {
		if (!document.hidden) pollTick(true);
	});
	var SHOP_THEMES = {
		cam: {
			"--night": "#431407",
			"--primary": "#c2410c",
			"--primary-2": "#ea580c",
			"--primary-hover": "#9a3412",
			"--accent": "#c2410c",
			"--tint": "#fff1e6"
		},
		la: {
			"--night": "#14361a",
			"--primary": "#2f7d2a",
			"--primary-2": "#3c9a35",
			"--primary-hover": "#23621f",
			"--accent": "#2f7d2a",
			"--tint": "#eaf6e8"
		},
		ngoc: {
			"--night": "#083b38",
			"--primary": "#0f766e",
			"--primary-2": "#14918a",
			"--primary-hover": "#0b5c56",
			"--accent": "#0f766e",
			"--tint": "#e3f4f2"
		}
	};
	apiCall("/widget/config").then((config) => {
		for (const [name, value] of Object.entries(SHOP_THEMES[config?.property?.theme] || {})) host.style.setProperty(name, value);
	}).catch(() => {});
	async function apiCall(path, body, timeoutMs) {
		const isFile = body instanceof Blob;
		const r = await fetch(api + path, {
			method: body ? "POST" : "GET",
			headers: {
				"content-type": isFile ? body.type : "application/json",
				"X-HostIA-Key": key
			},
			body: isFile ? body : body ? JSON.stringify(body) : void 0,
			signal: timeoutMs && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(timeoutMs) : void 0
		});
		const j = await r.json();
		if (!r.ok) throw Object.assign(new Error(j.error || "Có lỗi xảy ra"), { status: r.status });
		return j;
	}
	var PENDING_TTL_MS = 864e5;
	function readPending() {
		try {
			const raw = localStorage.getItem(pendingStorageKey);
			const parsed = raw ? JSON.parse(raw) : [];
			if (!Array.isArray(parsed)) return [];
			const now = Date.now();
			return parsed.filter((item) => item && typeof item.id === "string" && /^[A-Za-z0-9._:-]{8,160}$/.test(item.id) && typeof item.message === "string" && item.message.length > 0 && item.message.length <= 4e3 && Number.isFinite(Number(item.createdAt)) && now - Number(item.createdAt) >= 0 && now - Number(item.createdAt) < PENDING_TTL_MS).slice(-20);
		} catch {
			return [];
		}
	}
	function writePending(items) {
		try {
			if (!items.length) localStorage.removeItem(pendingStorageKey);
			else localStorage.setItem(pendingStorageKey, JSON.stringify(items.slice(-20)));
		} catch {}
	}
	function rememberPending(item) {
		const items = readPending().filter((x) => x.id !== item.id);
		items.push(item);
		writePending(items);
	}
	function forgetPending(id) {
		writePending(readPending().filter((x) => x.id !== id));
	}
	function queueSend(message, externalMessageId, mine, file) {
		sendQueue = sendQueue.then(() => sendOne(message, externalMessageId, mine, file), () => sendOne(message, externalMessageId, mine, file));
	}
	async function restore() {
		for (const item of readPending()) {
			const mine = add(item.message, "user");
			queueSend(item.message, item.id, mine);
		}
	}
	var QUICK = [
		"Xem thực đơn",
		"Đặt món giao tận nơi",
		"Đặt bàn"
	];
	var quick = null;
	function greet() {
		if (state === "greeting") {
			add("Dạ quán chào mình ạ. Mình cần xem thực đơn, đặt món hay giữ bàn thì nhắn em nha.");
			quick = el("div", "quick");
			for (const t of QUICK) {
				const b = el("button", "", t);
				b.type = "button";
				b.addEventListener("click", () => void send(t));
				quick.append(b);
			}
			scroll.append(quick);
			state = "asking";
			restore();
		}
	}
	if (inline) greet();
	else {
		q(".launcher").addEventListener("click", () => {
			panel.classList.toggle("open");
			voice?.cancel();
			if (panel.classList.contains("open")) {
				greet();
				input.focus();
			}
		});
		q(".close").addEventListener("click", () => {
			panel.classList.remove("open");
			voice?.cancel();
		});
	}
	async function sendOne(message, externalMessageId, mine, file) {
		const typing = el("div", "msg typing");
		typing.setAttribute("aria-label", "Nhân viên đang trả lời");
		typing.append(el("i", ""), el("i", ""), el("i", ""));
		if (file?.type !== "image") scroll.append(typing);
		scroll.scrollTop = scroll.scrollHeight;
		mine?.classList.toggle("sending", !!file);
		try {
			const payload = {
				property_id: "",
				conversation_id: conversation || void 0,
				external_user_id: getExternal(),
				external_message_id: externalMessageId,
				message
			};
			let out;
			for (let attempt = 0; attempt < 3; attempt++) try {
				out = file ? await apiCall("/chat/attachment?" + new URLSearchParams({
					external_user_id: getExternal(),
					external_message_id: externalMessageId,
					filename: file.name
				}), file.blob) : await apiCall("/chat/message", payload);
				break;
			} catch (error) {
				if (!(!error?.status || [
					500,
					502,
					503,
					504
				].includes(Number(error.status))) || attempt === 2) throw error;
				await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
			}
			if (!conversation) historyLoaded = true;
			conversation = out.conversation_id;
			save();
			forgetPending(externalMessageId);
			const own = out.inbound_message;
			if (mine && own?.id) {
				shown.set(Number(own.id), mine);
				fillMessage(mine, {
					...own,
					role: "guest"
				});
				followImages(mine);
			}
			if (file) URL.revokeObjectURL(file.url);
			typing.remove();
			const reply = out.ai_reply || (out.message?.role === "ai" ? out.message : null);
			if (reply && !shown.has(Number(reply.id))) addStoredMessage(reply);
			const actionShown = reply?.id ? renderedActions.has(Number(reply.id)) : false;
			if (reply?.id) renderedActions.add(Number(reply.id));
			if (!actionShown && out.action?.type === "ORDER") showOrder(out.action.data);
			if (!actionShown && out.action?.type === "BOOKING") showBooking(out.action.data);
			if (!actionShown && out.action?.type === "HANDOFF") {
				state = "handoff";
				add("Yêu cầu đã được chuyển đến nhân viên.", "");
			}
		} catch (e) {
			typing.remove();
			const terminalClientError = [
				400,
				401,
				403,
				404,
				413,
				415,
				422
			].includes(Number(e?.status));
			if (terminalClientError) forgetPending(externalMessageId);
			add(e.status && e.message || "Không gửi được tin nhắn.");
			if (mine && !terminalClientError) {
				const retry = el("button", "retry", "Gửi lại");
				retry.type = "button";
				retry.addEventListener("click", () => {
					retry.remove();
					if (!file) rememberPending({
						id: externalMessageId,
						message,
						createdAt: Date.now()
					});
					queueSend(message, externalMessageId, mine, file);
				}, { once: true });
				mine.append(retry);
			}
		} finally {
			mine?.classList.remove("sending");
		}
	}
	var newMessageId = () => typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : `widget-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
	function addMine(message) {
		quick?.remove();
		quick = null;
		const mine = add(message, "user");
		const typing = scroll.querySelector(".typing");
		if (typing) scroll.append(typing);
		return mine;
	}
	function send(message) {
		if (!message) return;
		const mine = addMine(message);
		const externalMessageId = newMessageId();
		rememberPending({
			id: externalMessageId,
			message,
			createdAt: Date.now()
		});
		queueSend(message, externalMessageId, mine);
	}
	function sendFile(file) {
		const mine = addMine("");
		if (file.type === "image") {
			mine.classList.add("pic");
			const img = el("img", "attachment");
			img.alt = file.name;
			img.src = file.url;
			mine.append(img);
			followImages(mine);
		} else {
			const audio = el("audio", "attachment-audio");
			audio.controls = true;
			audio.src = file.url;
			mine.append(audio);
		}
		queueSend("", newMessageId(), mine, file);
	}
	var MAX_IMAGE_BYTES = 0xa00000;
	var MAX_IMAGES = 10;
	var tray = q(".tray");
	var fileInput = q(".files");
	var images = [];
	function drawTray() {
		tray.hidden = !images.length;
		tray.replaceChildren(...images.map((image) => {
			const item = el("span", "");
			const img = el("img", "");
			img.src = image.url;
			img.alt = image.name;
			const remove = el("button", "", "✕");
			remove.type = "button";
			remove.setAttribute("aria-label", "Bỏ ảnh " + image.name);
			remove.addEventListener("click", () => {
				URL.revokeObjectURL(image.url);
				images = images.filter((other) => other !== image);
				drawTray();
			});
			item.append(img, remove);
			return item;
		}));
	}
	q(".pick").addEventListener("click", () => fileInput.click());
	fileInput.addEventListener("change", () => {
		for (const file of fileInput.files || []) if (!IMAGE_TYPES.split(",").includes(file.type)) add(`Dạ “${file.name}” không phải ảnh JPG, PNG, WEBP hay GIF nên em chưa gửi được ạ.`);
		else if (file.size > MAX_IMAGE_BYTES) add(`Dạ ảnh “${file.name}” nặng hơn 10 MB nên em chưa gửi được ạ.`);
		else if (images.length >= MAX_IMAGES) {
			add(`Dạ mỗi lần gửi tối đa ${MAX_IMAGES} ảnh, mình gửi tiếp ở lượt sau giúp em nha.`);
			break;
		} else images.push({
			type: "image",
			blob: file,
			name: file.name,
			url: URL.createObjectURL(file)
		});
		fileInput.value = "";
		drawTray();
	});
	var voice = null;
	var recorder = q(".rec");
	var done = q(".done");
	q(".mic").hidden = !(window.MediaRecorder && navigator.mediaDevices);
	function showRecorder(on) {
		recorder.hidden = !on;
		q("form.foot").hidden = on;
	}
	q(".mic").addEventListener("click", () => {
		if (voice) return;
		const time = q(".rec time");
		const level = q(".rec .level i");
		time.textContent = "0:00";
		level.style.width = "0";
		done.disabled = true;
		showRecorder(true);
		q(".cancel").focus();
		voice = recordVoice({
			onReady: () => {
				done.disabled = false;
				done.focus();
			},
			onLevel: (loudness, ms) => {
				time.textContent = formatDuration(ms / 1e3);
				level.style.width = `${Math.round(loudness * 100)}%`;
			},
			onRecorded: ({ blob, seconds, wasInterrupted }) => {
				if (wasInterrupted) return void add("Dạ micro bị ngắt giữa chừng, mình ghi lại giúp em nha.");
				const format = blob.type.split(";")[0].split("/")[1];
				sendFile({
					type: "audio",
					blob,
					name: `tin-nhan-thoai-${seconds}s.${format === "mp4" ? "m4a" : format}`,
					url: URL.createObjectURL(blob)
				});
			},
			onError: (message) => void add(message),
			onEnd: () => {
				voice = null;
				showRecorder(false);
				q(".mic").focus();
			}
		});
	});
	done.addEventListener("click", () => voice?.finish());
	q(".cancel").addEventListener("click", () => voice?.cancel());
	recorder.addEventListener("keydown", (ev) => {
		if (ev.key === "Escape") voice?.cancel();
	});
	q(".foot").addEventListener("submit", (ev) => {
		ev.preventDefault();
		const message = input.value.trim();
		for (const image of images) sendFile(image);
		images = [];
		drawTray();
		if (!message) return;
		input.value = "";
		input.focus();
		send(message);
	});
	var fallbackExternalId = "";
	function getExternal() {
		try {
			let id = localStorage.getItem(externalStorageKey);
			if (!id) {
				id = crypto.randomUUID();
				localStorage.setItem(externalStorageKey, id);
			}
			return id;
		} catch {
			if (!fallbackExternalId) fallbackExternalId = "guest-" + (typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
			return fallbackExternalId;
		}
	}
	var vnd = (n) => Number(n || 0).toLocaleString("vi-VN") + " ₫";
	function showOrder(o) {
		const c = el("div", "confirmed");
		c.append(el("h3", "", `✓ Đã lên đơn ${o.code}`));
		for (const it of o.items || []) c.append(el("p", "", `${it.qty} × ${it.name} — ${vnd(it.price * it.qty)}`));
		if (Number(o.delivery_fee)) c.append(el("p", "muted", `Phí giao hàng ${vnd(o.delivery_fee)}`));
		c.append(el("b", "", `Tổng ${vnd(o.total)}`));
		if (o.fulfillment === "delivery" && o.address) c.append(el("p", "muted", `Giao tới ${o.address}`));
		scroll.append(c);
		scroll.scrollTop = scroll.scrollHeight;
	}
	function showBooking(bk) {
		const c = el("div", "ticket"), top = el("div", "ticket-top"), at = (o) => new Date(bk.booked_at).toLocaleString("vi-VN", {
			timeZone: "Asia/Ho_Chi_Minh",
			...o
		});
		top.append(el("i", "", "✓"), el("b", "", "Đặt bàn thành công"), el("span", "", bk.code));
		c.append(top);
		for (const [k, v] of [
			["🕒 Giờ đến", at({
				hour: "2-digit",
				minute: "2-digit"
			})],
			["📅 Ngày", at({
				weekday: "short",
				day: "2-digit",
				month: "2-digit",
				year: "numeric"
			})],
			["👥 Số người", bk.party_size + " người"],
			["🪑 Bàn", [bk.table_code, bk.area].filter(Boolean).join(" · ")],
			["👤 Khách", bk.guest_name],
			["📞 Điện thoại", bk.guest_phone]
		]) if (v) {
			const r = el("p", "");
			r.append(el("span", "", k), el("b", "", v));
			c.append(r);
		}
		scroll.append(c);
		scroll.scrollTop = scroll.scrollHeight;
	}
	function renderAssistantAction(message) {
		const id = Number(message?.id);
		const action = message?.assistant_action;
		if (!id || !action || renderedActions.has(id)) return;
		renderedActions.add(id);
		if (action.type === "ORDER" && action.data) showOrder(action.data);
		else if (action.type === "BOOKING" && action.data) showBooking(action.data);
		else if (action.type === "HANDOFF") {
			state = "handoff";
			add("Yêu cầu đã được chuyển đến nhân viên.", "");
		}
	}
})();
