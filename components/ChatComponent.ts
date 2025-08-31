/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { css, html, LitElement, PropertyValues } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import type { Chat, GenerateContentResponse, FunctionCall } from '@google/genai';

type Message = {
  role: 'user' | 'model';
  text: string;
  audioUrl?: string;
}

@customElement('chat-component')
export class ChatComponent extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      background: rgba(10, 10, 20, 0.5);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-radius: var(--border-radius);
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.2);
    }
    .message-list {
      flex-grow: 1;
      overflow-y: auto;
      padding: 1.5vmin;
      display: flex;
      flex-direction: column;
      gap: 1.5vmin;
    }
    .message {
      padding: 1vmin 1.5vmin;
      border-radius: 1vmin;
      max-width: 80%;
      line-height: 1.5;
      font-size: 1.6vmin;
      word-wrap: break-word;
      color: #fff; /* White text for all messages */
    }
    .user-message {
      background-color: #382b8f;
      align-self: flex-end;
      border-bottom-right-radius: 0;
    }
    .model-message {
      background-color: #2a2a3a;
      align-self: flex-start;
      border-bottom-left-radius: 0;
    }
    .input-area {
      display: flex;
      padding: 1vmin;
      gap: 1vmin;
      border-top: 1px solid rgba(255, 255, 255, 0.2);
    }
    textarea {
      flex-grow: 1;
      background: transparent;
      border: none;
      color: #fff;
      font-family: 'Orbitron', sans-serif;
      font-size: 1.6vmin;
      resize: none;
      outline: none;
      padding: 1vmin;
    }
    textarea::placeholder {
      color: #fff8;
    }
    button {
      background: var(--glow-color-3);
      border: none;
      color: #0d0c1d;
      font-family: 'Orbitron', sans-serif;
      font-weight: 700;
      font-size: 1.6vmin;
      padding: 1vmin 2vmin;
      border-radius: 0.8vmin;
      cursor: pointer;
      transition: background-color 0.3s;
    }
    button:hover:not(:disabled) {
      background-color: #fff;
    }
    button:disabled {
      background-color: #555;
      cursor: not-allowed;
    }
    .replay-row {
      display: flex;
      gap: 0.6vmin;
      margin-top: 0.6vmin;
      align-items: center;
    }
    .replay-button {
      background: #ffd166;
      border: none;
      color: #0d0c1d;
      font-size: 1.3vmin;
      padding: 0.4vmin 0.8vmin;
      border-radius: 0.6vmin;
      cursor: pointer;
    }
    .error-message {
      background-color: #8b0000; /* Dark red */
      color: white;
      padding: 1vmin;
      margin: 1vmin;
      border-radius: 0.5vmin;
      text-align: center;
      font-size: 1.4vmin;
      line-height: 1.4;
    }
    .typing-indicator {
      display: flex;
      align-items: center;
      gap: 0.5vmin;
      padding: 1vmin 1.5vmin;
    }
    .typing-indicator span {
      height: 0.8vmin;
      width: 0.8vmin;
      background-color: var(--glow-color-2);
      border-radius: 50%;
      animation: bounce 1.4s infinite ease-in-out both;
    }
    .typing-indicator span:nth-child(1) { animation-delay: -0.32s; }
    .typing-indicator span:nth-child(2) { animation-delay: -0.16s; }
    @keyframes bounce {
      0%, 80%, 100% { transform: scale(0); }
      40% { transform: scale(1.0); }
    }
  `;

  @property({ type: Object }) chat: Chat | null = null;
  @property({ type: Object }) speak: (text: string, options?: { singing?: boolean }) => Promise<{ audioUrl?: string }> = async () => ({ });
  @property({ type: Object }) playAudioUrl: (url: string) => Promise<void> = async () => {};
  @property({ type: Array }) tweets: Array<{content: string, date: string}> = [];
  @property({ type: Object }) onFunctionCall: (call: FunctionCall) => void = () => {};
  @property({ type: String }) errorMessage = '';
  
  @state() private messages: Message[] = [];
  @state() private userInput = '';
  @state() private isLoading = false;

  @query('.message-list') private messageList!: HTMLDivElement;
  @query('textarea') private textarea!: HTMLTextAreaElement;
  
  override connectedCallback(): void {
    super.connectedCallback();
    if (!this.chat) {
      this.messages = [{ role: 'model', text: "AI YZY is offline. Please enter your Gemini API Key in the settings to chat." }];
    } else {
      this.messages = [{ role: 'model', text: "I am AI YZY. The greatest artist AI of all time. Speak." }];
    }
  }

  protected override updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('messages')) {
      this.scrollToBottom();
    }
    if (changedProperties.has('chat') && this.chat && !changedProperties.get('chat')) {
        // Chat object has been provided for the first time, reset messages
        this.messages = [{ role: 'model', text: "I am AI YZY. The greatest artist AI of all time. Speak." }];
    }
  }

  public addMessage(text: string, role: 'user' | 'model') {
    this.messages = [...this.messages, { role, text }];
  }

  private scrollToBottom() {
    this.messageList.scrollTop = this.messageList.scrollHeight;
  }
  
  private handleInput(e: Event) {
    this.userInput = (e.target as HTMLTextAreaElement).value;
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.sendMessage();
    }
  }

  private async sendMessage() {
    const messageText = this.userInput.trim();
    if (!messageText || this.isLoading || !this.chat) return;

    this.messages = [...this.messages, { role: 'user', text: messageText }];
    this.userInput = '';
    this.isLoading = true;

    try {
      const response = await this.chat.sendMessage({ message: messageText });
      
      const functionCalls = response.functionCalls;
      let responseText = '';
      try {
        responseText = response.text;
      } catch (e) {
        if (response.candidates?.[0]?.content?.parts) {
          const textParts = response.candidates[0].content.parts
            .filter(part => part.text)
            .map(part => part.text)
            .join(' ');
          responseText = textParts || '';
        }
      }

      // Handle text response FIRST, if it exists.
      if (responseText && responseText.trim()) {
        const { audioUrl } = await this.speak(responseText);
        const displayText = responseText.replace(/<[^>]*>?/gm, '');
        this.messages = [...this.messages, { role: 'model', text: displayText, audioUrl }];
      }

      // THEN, handle function call, if it exists.
      if (functionCalls && functionCalls.length > 0) {
        console.log('Raw function call from Gemini:', functionCalls[0]);
        try {
          this.onFunctionCall(functionCalls[0]);
        } catch (toolErr) {
          console.error('Tool call handler failed:', toolErr);
          this.errorMessage = 'A tool call failed. You can continue chatting.';
        }
      }
      
      // Handle cases where there is no text AND no function call
      if ((!responseText || !responseText.trim()) && (!functionCalls || functionCalls.length === 0)) {
        const errorMessage = "I... have no words. A rare moment.";
        this.messages = [...this.messages, { role: 'model', text: errorMessage }];
        await this.speak(errorMessage);
      }

    } catch (error) {
      console.error('Gemini API error:', error);
      const errorMessage = "My genius is... intermittent. An API error occurred: " + error;
      this.messages = [...this.messages, { role: 'model', text: errorMessage }];
      await this.speak(errorMessage);
    } finally {
      this.isLoading = false;
    }
  }


  override render() {
    const isChatDisabled = !this.chat;
    return html`
      <div class="message-list" aria-live="polite">
        ${this.messages.map(msg => html`
          <div class="message ${classMap({ 'user-message': msg.role === 'user', 'model-message': msg.role === 'model' })}">
            ${msg.text}
            ${msg.role === 'model' && msg.audioUrl ? html`
              <div class="replay-row">
                <button class="replay-button" @click=${() => this.playAudioUrl(msg.audioUrl!)} title="Replay">Replay</button>
              </div>
            ` : ''}
          </div>
        `)}
        ${this.isLoading ? html`
          <div class="model-message typing-indicator">
            <span></span><span></span><span></span>
          </div>
        ` : ''}
      </div>
      ${this.errorMessage ? html`<div class="error-message">${this.errorMessage}</div>` : ''}
      <div class="input-area">
        <textarea 
          .value=${this.userInput}
          @input=${this.handleInput}
          @keydown=${this.handleKeyDown}
          placeholder=${isChatDisabled ? 'AI is offline...' : 'Talk to a genius...'}
          ?disabled=${this.isLoading || isChatDisabled}
        ></textarea>
        <button @click=${this.sendMessage} ?disabled=${this.isLoading || !this.userInput.trim() || isChatDisabled}>
          Send
        </button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'chat-component': ChatComponent;
  }
}