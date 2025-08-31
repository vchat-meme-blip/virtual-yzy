/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { throttle } from '../utils/throttle';
import type { Chat, FunctionCall } from '@google/genai';
import './ChatComponent';

@customElement('kanye-modal')
export class KanyeModal extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      align-items: center;
      width: min(95vw, 1050px);
      height: min(90vh, 680px);
      background: transparent;
      border-radius: var(--border-radius);
      border: 1.5px solid #ff1f1f;
      box-shadow: 
        0 0 10px #ff1f1f, 
        0 0 25px #ff1f1f, 
        0 0 50px #ff1f1f inset;
      padding: 2vmin;
      overflow: hidden;
      gap: 1.5vmin;
      position: relative; /* For positioning info button */
    }
    .info-button {
      position: absolute;
      top: 1.5vmin;
      right: 1.5vmin;
      background: none;
      border: none;
      color: #fff8;
      cursor: pointer;
      z-index: 15;
      padding: 0.5vmin;
      transition: color 0.3s, transform 0.3s;
    }
    .info-button:hover {
      color: #fff;
      transform: scale(1.1);
    }
    .info-button svg {
      width: 2.5vmin;
      height: 2.5vmin;
    }
    .info-tooltip {
      position: absolute;
      top: 5vmin;
      right: 1.5vmin;
      background: #fff;
      color: #0d0c1d;
      padding: 1.5vmin;
      border-radius: 1vmin;
      width: min(40ch, 80vw);
      font-size: 1.4vmin;
      line-height: 1.6;
      z-index: 14;
      box-shadow: 0 4px 20px rgba(0,0,0,0.25);
      opacity: 0;
      transform: translateY(-10px);
      pointer-events: none;
      transition: opacity 0.3s ease, transform 0.3s ease;
    }
    .info-tooltip.visible {
      opacity: 1;
      transform: translateY(0);
      pointer-events: all;
    }
    .info-tooltip h3 {
      margin: 0 0 1vmin 0;
      font-size: 1.6vmin;
    }
    .info-tooltip p {
      margin: 0;
    }
    .header {
      text-align: center;
      flex-shrink: 0;
      position: relative;
      width: 100%;
      padding: 2vmin 4vmin 0 4vmin;
      margin-bottom: 1vmin;
      box-sizing: border-box;
    }
    .header::before {
      content: '';
      position: absolute;
      top: 0;
      left: 50%;
      transform: translateX(-50%);
      width: 80%;
      height: 2px;
      background-color: #ff1f1f;
      box-shadow: 0 0 8px #ff1f1f, 0 0 12px #ff1f1f;
      border-radius: 2px;
    }
    .header h1 {
      font-size: 4.5vmin;
      font-weight: 900;
      margin: 0;
      color: #fff;
      letter-spacing: 2px;
    }
    .header p {
      font-size: 1.6vmin;
      margin: 0.5vmin auto 0;
      color: var(--primary-text);
      max-width: 60ch;
    }

    .content-wrapper {
      display: flex;
      flex-grow: 1;
      width: 100%;
      height: 1px;
      gap: 2vmin;
      position: relative;
    }

    .svg-container {
      width: 65%;
      height: 100%;
      filter: drop-shadow(0 0 10px #000a);
      transition: filter 0.2s linear;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }
    
    .thought-bubble {
      position: absolute;
      top: 10px;
      left: 10px;
      background: rgba(20, 15, 45, 0.8);
      backdrop-filter: blur(5px);
      color: #fff;
      padding: 1vmin 1.5vmin;
      border-radius: 1vmin;
      border: 1px solid #00f2ff;
      max-width: 250px;
      font-size: 1.4vmin;
      z-index: 10;
      opacity: 0;
      transform: translateY(-20px) scale(0.9);
      transition: opacity 0.4s ease, transform 0.4s ease;
      pointer-events: none;
    }

    .thought-bubble.visible {
      opacity: 1;
      transform: translateY(0) scale(1);
    }

    .art-display {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 20;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.5s ease;
    }

    .art-display.visible {
      opacity: 1;
      pointer-events: all;
    }

    .art-display img {
      max-width: 90%;
      max-height: 90%;
      border: 3px solid #ff1f1f;
      box-shadow: 0 0 25px #ff1f1f;
    }
    
    .background { fill: transparent; }
    /* Static Iconic Colors */
    .hair { fill: #201515; }
    .neck, .face { fill: #815736; }
    .shirt { fill: #EFEAE6; }
    .shirt-shadow { fill: #BAB3B1; }
    .coat { fill: #C5C5C5; }
    .coat-shadow { fill: #716B6B; }
    .lapel { fill: #B8B8B8; }
    .rose { fill: #B22237; }
    .mic-stand { fill: #464646; }
    .button { fill: #464646; }

    /* Reactive Glasses */
    .glasses-path {
      fill: var(--audio-glow-color);
      filter: drop-shadow(0 0 8px var(--audio-glow-color));
      transition: fill 0.2s, filter 0.2s;
    }

    chat-component {
      width: 35%;
      height: 100%;
    }
    
    /* --- ANIMATION --- */
    /* Subtle idle breathing on the overall SVG (kept separate from speaking head-bob on inner group) */
    @keyframes breathe {
      0%, 100% { transform: translateY(0) scale(1); }
      50% { transform: translateY(1.2px) scale(1.008); }
    }
    .svg-container svg.breathing {
      transform-origin: 50% 60%;
      animation: breathe 3.4s ease-in-out infinite;
    }
    @keyframes head-bob {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(1px); }
    }
    @keyframes mouth-talk {
      0%, 100% { transform: scaleY(1); }
      50% { transform: scaleY(1.1) translateY(1px); }
    }
    @keyframes left-arm-gesture {
      0% { transform: rotate(0deg); }
      50% { transform: rotate(-5deg) translateX(-2px) translateY(2px); }
      100% { transform: rotate(0deg); }
    }
    @keyframes right-arm-gesture {
      0% { transform: rotate(0deg); }
      50% { transform: rotate(5deg) translateX(2px) translateY(2px); }
      100% { transform: rotate(0deg); }
    }

    .kanye-figure.speaking {
      animation: head-bob 0.4s ease-in-out infinite;
    }
    .kanye-figure.speaking .mouth-anim {
      transform-origin: center;
      animation: mouth-talk 0.2s linear infinite;
    }

    .speaking #left-arm {
      animation: left-arm-gesture 1s infinite ease-in-out;
      transform-origin: 155px 100px; /* Approximate shoulder pivot */
    }

    .speaking #right-arm {
      animation: right-arm-gesture 1s infinite ease-in-out;
      transform-origin: 215px 100px; /* Approximate shoulder pivot */
    }

    @media (max-width: 768px) {
      :host {
        width: 100vw;
        height: 100vh;
        border: none;
        border-radius: 0;
        padding: 1vmin 1vmin 80px 1vmin;
        box-shadow: none;
        box-sizing: border-box;
      }
      .header h1 { font-size: 7vmin; }
      .header p { font-size: 2.5vmin; }
      .info-button svg { width: 4vmin; height: 4vmin; }
      .info-tooltip { font-size: 2vmin; top: 7vmin; }

      .content-wrapper {
        flex-direction: column;
        justify-content: flex-end;
      }
      
      .svg-container {
        position: absolute;
        top: 12vh;
        left: 0;
        right: 0;
        width: 100%;
        height: 75%;
        z-index: 1;
      }
      
      chat-component {
        width: 100%;
        height: 30%;
        z-index: 2;
        border-radius: var(--border-radius);
      }

      .thought-bubble {
        font-size: 2vmin;
      }
    }
  `;

  @property({ type: Number }) audioLevel = 0;
  @property({ type: Object }) chat: Chat | null;
  @property({ type: Object }) speak: (text: string, options?: { singing?: boolean }) => void;
  @property({ type: Object }) playAudioUrl?: (url: string) => Promise<void>;
  @property({ type: Array }) KANYE_TWEETS: Array<{content: string, date: string}>;
  @property({ type: Object }) onFunctionCall: (call: FunctionCall) => void;

  @state() private thoughtText = '';
  @state() private isThinking = false;
  @state() private isInfoVisible = false;
  @state() private artImageUrl: string | null = null;
  
  constructor(
    chat: Chat | null, 
    speak: (text: string, options?: { singing?: boolean }) => void, 
    tweets: Array<{content: string, date: string}>,
    onFunctionCall: (call: FunctionCall) => void,
  ) {
    super();
    this.chat = chat;
    this.speak = speak;
    this.KANYE_TWEETS = tweets;
    this.onFunctionCall = onFunctionCall;
  }

  private readonly updateVisuals = throttle(() => {
    if (!this.isConnected) return;
    const hue = this.audioLevel * 480;
    const glowColor = `hsl(${hue % 360}, 100%, 60%)`;
    
    this.style.setProperty('--audio-hue', `${hue}deg`);
    this.style.setProperty('--audio-glow-color', glowColor);
  }, 50);

  public startSpeakingAnimation() {
    this.shadowRoot?.querySelector('.kanye-figure')?.classList.add('speaking');
  }

  public stopSpeakingAnimation() {
    this.shadowRoot?.querySelector('.kanye-figure')?.classList.remove('speaking');
  }

  override update(changedProperties: Map<string, unknown>) {
    super.update(changedProperties);
    if (changedProperties.has('audioLevel')) {
      this.updateVisuals();
    }
  }
  
  public showThoughtBubble(text: string, durationMs: number = 4000) {
    this.thoughtText = text;
    this.isThinking = true;
    
    // Clear any existing timeout
    if (this.thoughtBubbleTimeout) {
      clearTimeout(this.thoughtBubbleTimeout);
    }
    
    // If text starts with a quote, it's likely a tweet - show it longer
    const isTweet = text.startsWith('"') && text.includes('"');
    const actualDuration = isTweet ? 8000 : durationMs;
    
    this.thoughtBubbleTimeout = setTimeout(() => {
      this.isThinking = false;
    }, actualDuration);
  }
  
  private thoughtBubbleTimeout: ReturnType<typeof setTimeout> | null = null;

  public addMessageToChat(text: string, role: 'user' | 'model') {
    const chatComponent = this.shadowRoot?.querySelector('chat-component');
    if (chatComponent) {
      (chatComponent as any).addMessage(text, role);
    }
  }

  public displayArt(base64Image: string) {
    this.artImageUrl = `data:image/png;base64,${base64Image}`;
    // Clicking the art display will hide it
    const artDisplay = this.shadowRoot?.querySelector('.art-display');
    artDisplay?.addEventListener('click', () => {
      this.artImageUrl = null;
    }, { once: true });
  }

  private toggleInfo() {
    this.isInfoVisible = !this.isInfoVisible;
  }

  override render() {
    return html`
      <button class="info-button" @click=${this.toggleInfo} title="About AI YZY">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 15c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1s1 .45 1 1v4c0 .55-.45 1-1 1zm1-8h-2V7h2v2z"></path></svg>
      </button>
      <div class="info-tooltip ${this.isInfoVisible ? 'visible' : ''}">
        <h3>About AI YZY</h3>
        <p>This is an interactive art and music experiment. Chat with an AI inspired by a genius, take control of the music as a DJ, and command the AI to create visual art.</p>
      </div>

      <div class="art-display ${this.artImageUrl ? 'visible' : ''}">
        ${this.artImageUrl ? html`<img src="${this.artImageUrl}" alt="AI Generated Art">` : ''}
      </div>

      <div class="header">
        <h1>AI YZY</h1>
        <p>An interactive musical tribute. Chat with an AI inspired by a genius. Take control and become the DJ.</p>
      </div>
      <div class="content-wrapper">
        <div class="svg-container">
          <div class="thought-bubble ${this.isThinking ? 'visible' : ''}">"${this.thoughtText}"</div>
          <svg class="breathing" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 288" style="overflow: visible; width: 100%; height: 100%;">
            <g class="kanye-figure">
              <path class="background" d="M0 0L360 0 360 288 0 288 0 0z"/>
              <path class="neck" d="M161 75L160 85 179 111 201 108 212 83 211 71" />
              <path class="face" d="M161 85L170 88 166 80 205 78 206 85 210 83 210 87C210 87 204 98 204 99 204 99 192 106 191 106 191 106 177 105 177 105L167 96 162 89 161 86 161 85z" />
              <path class="shirt" d="M160 84L132 114 168 239 211 240 228 103 212 83C212 83 197 97 191 98 185 100 182 98 182 98 182 98 160 86 160 84z" />
              <path class="hair" d="M153 33C153 33 152 0 163-7 175-15 183-17 188-16 193-16 209-12 214-4 219 4 224 16 220 37 217 57 178 43 178 43L159 42 153 33z" />
              <path class="face" d="M174 89C174 89 155 74 156 62 156 51 153 54 153 46 153 38 152 34 154 34 155 34 157 31 157 28 157 26 160 5 164 4 169 3 185 7 208 4 223 3 217 58 216 61 215 63 212 74 207 79 202 84 197 89 192 90 187 92 174 90 174 89z" />
              <path class="face" d="M218 40C218 40 221 34 223 37 224 40 219 59 217 58 214 56 218 40 218 40z" fill="#815736"/>
              <path class="face" d="M155 34C155 34 146 30 154 53 162 75 155 35 155 34z" />
              <g class="mouth-anim">
                <path class="hair" d="M174 90C174 90 166 79 169 70 172 61 182 58 182 58 183 58 188 58 188 58 188 58 200 62 201 67 202 72 206 87 193 90 179 94 174 90 174 90z"/>
                <path class="face" d="M183 80C183 80 172 79 173 75 173 71 173 66 179 63 184 61 189 61 189 61 189 61 197 64 197 69 198 73 199 78 190 79 181 80 183 80 183 80z" />
              </g>
              <path class="shirt-shadow" d="M157 104L169 119 184 99 185 99 169 120 157 104z" />
              <path class="shirt-shadow" d="M215 105L207 120 190 98 189 99 207 121 215 105z" />
              <path class="shirt-shadow" d="M183 195L184 101 182 102" />
              <g id="left-arm">
                <path class="coat" d="M151 98C151 98 100 123 96 123 92 124 72 253 73 288 75 322 118 293 118 293L189 295 188 226 168 179 161 150 151 112 151 98z"/>
                <path class="coat-shadow" d="M190 229C190 229 156 118 156 103 156 87 157 88 157 88 157 88 138 106 136 109 134 112 144 114 144 114L131 121 189 236 190 229z"/>
                <path class="lapel" d="M190 233C190 233 157 117 157 101 157 85 160 85 160 85 160 85 137 104 136 107 134 110 141 114 141 114L130 121 188 240 190 233z"/>
              </g>
              <g id="right-arm">
                <path class="coat" d="M183 295C183 295 179 274 186 248 193 222 210 143 211 135 212 128 215 104 215 99 214 94 211 84 211 84 211 84 217 91 220 96 223 101 272 130 279 128 285 125 295 217 299 249 303 281 304 295 304 295L183 295z" />
                <path class="lapel" d="M188 238C188 238 207 191 212 182 218 173 241 125 241 125L232 117 239 115C239 115 214 80 212 84 210 89 225 79 206 158 187 238 188 238 188 238z" />
              </g>
              <path class="button" d="M191 250C188 250 187 248 187 246 187 244 188 242 191 242 193 242 195 244 195 246 195 248 193 250 191 250z"/>
              <path class="rose" d="M212 147L217 155 225 163 229 168 229 169C229 169 235 163 238 158 243 152 244 150 244 148 244 146 244 146 242 143 240 140 236 138 234 138 232 138 230 139 229 139 228 139 223 134 220 134 216 135 214 135 213 137 211 140 210 143 212 147z"/>
              <path class="mic-stand" d="M265 299C265 299 260 266 258 261 257 256 257 250 257 242 257 235 253 232 254 223 255 214 257 205 257 198 257 191 261 183 261 183 261 183 260 227 262 234 264 241 267 290 267 290L267 298"/>
              <path class="mic-stand" d="M112 293C112 293 118 261 119 255 121 250 120 244 120 236 120 229 125 226 123 217 122 208 121 200 121 192 121 185 116 177 116 177 116 177 118 221 116 228 114 235 110 284 110 284L110 292"/>
            </g>
            <g transform="translate(140, -5) scale(0.9)">
              <path class="glasses-path" d="M93.734 46.364c-0.364-0.361-0.861-0.383-1.355-0.679-1.041-0.623-1.565-3.314-5.128-6.398-3.563-3.084-13.561-3.174-15.646-3.231-10.128-0.279-16.775 0.776-21.097 0.776v-0.008c-4.324 0-10.973-1.055-21.106-0.776-2.087 0.057-12.088 0.148-15.653 3.233s-4.089 5.778-5.13 6.402c-0.494 0.295-0.991 0.317-1.355 0.678s-0.256 1.22-0.226 2.328c0.031 1.108 0.041 2.202 0.226 2.522 0.185 0.32 0.485 0.439 1.162 0.841 0.677 0.402 0.733 0.177 1.484 3.88 0.752 3.703 2.411 7.291 5.421 9.441 1.417 1.012 7.425 2.684 12.585 2.166 4.637-0.465 7.79-1.681 10.117-3.293l0.117 0.002-0.001-0.083c3.197-2.258 4.821-5.267 6.644-8.072 3.156-4.856 2.617-8.374 5.715-8.374v0.002c3.096 0 2.558 3.516 5.712 8.37 1.822 2.803 3.445 5.811 6.641 8.068l-0.001 0.083 0.117-0.002c2.326 1.61 5.478 2.826 10.113 3.291 5.158 0.517 11.163-1.153 12.579-2.165 3.009-2.149 4.667-5.735 5.419-9.436 0.752-3.701 0.807-3.476 1.484-3.878 0.677-0.402 0.977-0.521 1.161-0.84 0.185-0.319 0.195-1.413 0.226-2.521 0.031-1.108 0.139-1.966-0.225-2.327z m-77.08-6.308c0.215-0.071 7.327-0.192 14.473-0.316 6.801-0.118 13.159-0.271 13.437-0.169 0.213 0.078 1.322 0.36 1.689 2.383l-32.604 0.497c1.329-1.76 2.853-2.345 3.005-2.395z m9.163 24.993c-3.079 0-5.525-0.344-7.455-1.132l14.005 0.234c-1.9 0.569-4.074 0.898-6.55 0.898z m10.429-2.578l-20.697-0.346a8.937 8.937 0 0 1-1.71-2.297l25.445 0.316a15.806 15.806 0 0 1-3.038 2.327z m4.897-4.535c-0.112 0.161-0.228 0.321-0.347 0.48l-27.716-0.343a17.02 17.02 0 0 1-0.427-1.43 25.052 25.052 0 0 1-0.139-0.585l29.775 0.07a26.884 26.884 0 0 1-1.146 1.808z m2.088-3.552l-31.048-0.073a36.98 36.98 0 0 1-0.272-2.06l32.457-0.368a35.61 35.61 0 0 1-1.137 2.501z m1.798-4.254l-33.254 0.377a24.301 24.301 0 0 1-0.017-2.254l33.983-0.476a30.098 30.098 0 0 1-0.712 2.353z m1.309-5.838a16.936 16.936 0 0 1-0.218 1.732l-34.194 0.479c0.068-0.421 0.157-0.817 0.269-1.177 0.125-0.399 0.266-0.77 0.42-1.114l33.752-0.514c-0.005 0.19-0.014 0.387-0.029 0.594z m10.112-4.714c0.277-0.102 6.634 0.051 13.431 0.169 7.143 0.124 14.253 0.245 14.467 0.316 0.151 0.05 1.675 0.635 3.004 2.393l-32.59-0.496c0.367-2.023 1.475-2.304 1.688-2.382z m-1.774 4.718a12.894 12.894 0 0 1-0.029-0.593l33.738 0.514c0.154 0.344 0.295 0.715 0.419 1.114 0.112 0.36 0.201 0.755 0.269 1.176l-34.18-0.479a17.281 17.281 0 0 1-0.217-1.732z m20.513 20.746c-2.474 0-4.648-0.329-6.547-0.897l13.999-0.234c-1.93 0.787-4.374 1.131-7.452 1.131z m10.264-2.923l-20.688 0.346a15.764 15.764 0 0 1-3.037-2.326l25.435-0.315a8.984 8.984 0 0 1-1.71 2.295z m2.895-5.479c-0.127 0.502-0.27 0.978-0.427 1.429l-27.705 0.343c-0.12-0.159-0.235-0.319-0.347-0.48a27.108 27.108 0 0 1-1.145-1.807l29.762-0.07c-0.046 0.208-0.092 0.404-0.138 0.585z m0.469-2.33l-31.035 0.073a35.124 35.124 0 0 1-1.136-2.5l32.443 0.367a36.06 36.06 0 0 1-0.272 2.06z m0.408-3.803l-33.24-0.376a29.826 29.826 0 0 1-0.711-2.353l33.969 0.476c0.03 0.727 0.021 1.489-0.018 2.253z" />
            </g>
          </svg>
        </div>
        <chat-component 
          .chat=${this.chat} 
          .speak=${this.speak} 
          .playAudioUrl=${this.playAudioUrl}
          .tweets=${this.KANYE_TWEETS}
          .onFunctionCall=${this.onFunctionCall}
        ></chat-component>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'kanye-modal': KanyeModal
  }
}