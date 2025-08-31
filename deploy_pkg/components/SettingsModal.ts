/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { css, html, LitElement } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';

@customElement('settings-modal')
export class SettingsModal extends LitElement {
  static override styles = css`
    .settings-modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 1000;
      background: rgba(0, 0, 0, 0.6);
      display: flex;
      justify-content: center;
      align-items: center;
      animation: fadeIn 0.3s ease;
    }
    .settings-modal-content {
      width: min(90vw, 500px);
      background: rgba(20, 15, 45, 0.85);
      backdrop-filter: blur(15px);
      -webkit-backdrop-filter: blur(15px);
      border-radius: var(--border-radius);
      border: 1px solid rgba(255, 255, 255, 0.3);
      padding: 3vmin;
      display: flex;
      flex-direction: column;
      gap: 2vmin;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.37);
      animation: slideIn 0.4s cubic-bezier(0.25, 1, 0.5, 1);
    }
    h2 {
        margin: 0;
        font-size: 3vmin;
        color: #fff;
        text-align: center;
    }
    p {
        margin: 0;
        font-size: 1.6vmin;
        color: #ccc;
        text-align: center;
        line-height: 1.5;
    }
    a {
        color: var(--glow-color-3);
    }
    .input-group {
        display: flex;
        flex-direction: column;
        gap: 1vmin;
    }
    label {
        font-size: 1.6vmin;
        color: #ddd;
    }
    input {
        background: rgba(0, 0, 0, 0.4);
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 8px;
        padding: 1.5vmin;
        color: #fff;
        font-family: 'Orbitron', sans-serif;
        font-size: 1.6vmin;
        outline: none;
        transition: border-color 0.3s, box-shadow 0.3s;
    }
    input:focus {
        border-color: var(--glow-color-3);
        box-shadow: 0 0 8px var(--glow-color-3);
    }
    .buttons {
        display: flex;
        justify-content: flex-end;
        gap: 1.5vmin;
        margin-top: 1vmin;
    }
    .buttons button {
        padding: 1vmin 2.5vmin;
        font-family: 'Orbitron', sans-serif;
        font-size: 1.6vmin;
        font-weight: 700;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.3s ease;
        -webkit-font-smoothing: antialiased;
    }
    .save-button {
        background: var(--glow-color-3);
        color: #0d0c1d;
        border: none;
    }
    .save-button:hover {
        background: #fff;
    }
    .close-button {
        background: transparent;
        color: #fff;
        border: 1px solid rgba(255, 255, 255, 0.3);
    }
    .close-button:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: #fff;
    }
     @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
     @keyframes slideIn { from { transform: translateY(50px) scale(0.95); opacity: 0; } to { transform: translateY(0) scale(1); opacity: 1; } }
  `;

  @property({ type: Boolean }) shown = false;
  @property({ type: Boolean }) isInitialSetup = false;
  @property({ type: Function }) onClose: () => void = () => {};
  @property({ type: Function }) onSave: () => void = () => {};

  @state() private apiKey = '';
  @query('#api-key-input') private apiKeyInput!: HTMLInputElement;

  override connectedCallback() {
    super.connectedCallback();
    if (this.shown) {
      this.loadKey();
    }
  }

  override updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('shown') && this.shown) {
      this.loadKey();
      // Ensure focus happens after render
      setTimeout(() => this.apiKeyInput?.focus(), 100);
    }
  }

  private loadKey() {
    const storedKey = localStorage.getItem('gemini-api-key');
    if (storedKey) {
      this.apiKey = storedKey;
    }
  }

  private handleSave() {
    const key = this.apiKey.trim();
    if (key) {
      localStorage.setItem('gemini-api-key', key);
      this.onSave();
      this.onClose();
    }
  }

  private handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      this.onClose();
    }
  }

  override render() {
    if (!this.shown) return html``;

    return html`
      <div class="settings-modal-overlay" @click=${this.handleOverlayClick}>
        <div class="settings-modal-content" @click=${(e: MouseEvent) => e.stopPropagation()}>
          <h2>Settings</h2>
          <p>
            Please provide your Google AI Gemini API key to enable chat functionality. You can get one from
            <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>.
          </p>
          <div class="input-group">
            <label for="api-key-input">Gemini API Key</label>
            <input 
              id="api-key-input" 
              type="password" 
              placeholder="Enter your API Key"
              .value=${this.apiKey}
              @input=${(e: Event) => this.apiKey = (e.target as HTMLInputElement).value}
            />
          </div>
          <div class="buttons">
            ${!this.isInitialSetup ? html`<button class="close-button" @click=${this.onClose}>Close</button>` : ''}
            <button class="save-button" @click=${this.handleSave}>Save & Start</button>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'settings-modal': SettingsModal;
  }
}
