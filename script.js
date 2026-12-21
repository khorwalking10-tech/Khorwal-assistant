const videoEl = document.getElementById("videoPreview");
const canvasEl = document.getElementById("snapCanvas");
const orbEl = document.getElementById("orb");
const statusBadge = document.getElementById("statusBadge");
const chatLog = document.getElementById("chatLog");
const systemPromptInput = document.getElementById("systemPromptInput");
const promptInput = document.getElementById("promptInput");

let mediaStream = null;
let history = [];

function setStatus(text) { statusBadge.textContent = text; }

function addMessage(role, text) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.textContent = text;
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "hi-IN";
  utter.onstart = () => orbEl.classList.add("speaking");
  utter.onend = () => orbEl.classList.remove("speaking");
  utter.onerror = () => orbEl.classList.remove("speaking");
  window.speechSynthesis.speak(utter);
}

function captureFrameBase64() {
  if (!mediaStream || !videoEl.videoWidth) return null;
  canvasEl.width = videoEl.videoWidth;
  canvasEl.height = videoEl.videoHeight;
  canvasEl.getContext("2d").drawImage(videoEl, 0, 0);
  return canvasEl.toDataURL("image/jpeg", 0.7).split(",")[1];
}

async function askAssistant(userText, includeCamera = false) {
  addMessage("user", includeCamera ? `[Camera + Text] ${userText}` : userText);

  const parts = [{ text: userText }];
  if (includeCamera) {
    const base64 = captureFrameBase64();
    if (base64) parts.push({ inlineData: { mimeType: "image/jpeg", data: base64 } });
  }

  history.push({ role: "user", parts });
  setStatus("Thinking...");

  try {
    const res = await fetch("/.netlify/functions/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: systemPromptInput.value.trim(),
        contents: history
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || data.error || "Request failed");

    const reply =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ||
      "Jawab nahi mila.";

    history.push({ role: "model", parts: [{ text: reply }] });
    addMessage("assistant", reply);
    speak(reply);
    setStatus("Ready");
  } catch (err) {
    setStatus("Error");
    addMessage("assistant", `Error: ${err.message}`);
  }
}

document.getElementById("camBtn").addEventListener("click", async () => {
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
    videoEl.srcObject = null;
    document.getElementById("camBtn").textContent = "Camera On";
    setStatus("Camera Off");
    return;
  }
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    videoEl.srcObject = mediaStream;
    document.getElementById("camBtn").textContent = "Camera Off";
    setStatus("Camera Live");
  } catch (err) {
    addMessage("assistant", `Camera error: ${err.message}`);
  }
});

document.getElementById("micBtn").addEventListener("click", () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    addMessage("assistant", "Chrome mein open karein.");
    return;
  }
  const rec = new SR();
  rec.lang = "hi-IN";
  setStatus("Listening...");
  rec.onresult = (e) => askAssistant(e.results[0][0].transcript, Boolean(mediaStream));
  rec.onerror = () => setStatus("Mic Error");
  rec.onend = () => { if (statusBadge.textContent === "Listening...") setStatus("Ready"); };
  rec.start();
});

document.getElementById("snapBtn").addEventListener("click", () => {
  const q = promptInput.value.trim() || "Camera mein jo cheez dikh rahi hai uska short review do.";
  askAssistant(q, true);
  promptInput.value = "";
});

document.getElementById("stopVoiceBtn").addEventListener("click", () => {
  window.speechSynthesis.cancel();
  orbEl.classList.remove("speaking");
});

document.getElementById("marginBtn").addEventListener("click", () => {
  const cost = 250, sell = 499;
  addMessage("assistant", `Margin Check: Cost ₹${cost}, Sell ₹${sell} -> Profit ₹${sell - cost} (${(((sell - cost) / sell) * 100).toFixed(1)}%).`);
});

document.getElementById("clearBtn").addEventListener("click", () => {
  history = [];
  chatLog.innerHTML = "";
});

document.getElementById("chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = promptInput.value.trim();
  if (!q) return;
  askAssistant(q, false);
  promptInput.value = "";
});
