/**
 * FlashType - Typing Speed Test Engine
 * Implements a state-machine typing engine, Web Audio clicking synthesizer,
 * LocalStorage history tracking, and beautiful Chart.js analytics graphs.
 */

(function () {
  // ==========================================
  // 1. Application State
  // ==========================================
  const state = {
    // Configuration
    mode: 'time', // 'time' | 'words' | 'custom'
    timeLimit: 30, // 15 | 30 | 60 | 120
    wordLimit: 25, // 10 | 25 | 50 | 100
    activeVocab: 'standard', // 'standard' | 'code' | 'complex'
    customText: '',
    soundOn: true,
    theme: 'carbon',

    // Test Variables
    words: [], // Array of word data: { text: String, chars: Array, element: HTMLElement }
    currentWordIndex: 0,
    currentCharIndex: 0,
    isStarted: false,
    isFinished: false,
    
    // Timer & Interval references
    timeLeft: 30,
    elapsedSeconds: 0,
    timerInterval: null,
    
    // Performance Tracking
    totalKeystrokes: 0,
    correctKeystrokes: 0,
    incorrectKeystrokes: 0,
    
    // Dynamic history for the chart (sampled every second)
    chartSamples: [],
    
    // Chart.js instance reference
    chartInstance: null
  };

  // Themes list
  const THEMES = [
    { id: 'carbon', name: 'Dark Carbon', accent: '#e5b83b', bg: '#1e1e24' },
    { id: 'cyberpunk', name: 'Cyberpunk', accent: '#00f3ff', bg: '#140d21' },
    { id: 'forest', name: 'Forest Glow', accent: '#2ed573', bg: '#0f1c16' },
    { id: 'ocean', name: 'Ocean Deep', accent: '#5bc0be', bg: '#0b132b' },
    { id: 'solarized', name: 'Solarized Light', accent: '#b58900', bg: '#fdf6e3' }
  ];

  // ==========================================
  // 2. DOM Elements
  // ==========================================
  const DOM = {
    body: document.body,
    logoRefresh: document.getElementById('logo-refresh'),
    btnSound: document.getElementById('btn-sound'),
    btnTheme: document.getElementById('btn-theme'),
    btnHistory: document.getElementById('btn-history'),
    
    configMode: document.getElementById('config-mode'),
    configSubOptions: document.getElementById('config-sub-options'),
    configSubLabel: document.getElementById('config-sub-label'),
    configSubValues: document.getElementById('config-sub-values'),
    configVocabGroup: document.getElementById('config-vocab-group'),
    configVocab: document.getElementById('config-vocab'),
    
    testPanel: document.getElementById('test-panel'),
    typingInput: document.getElementById('typing-input'),
    liveTimer: document.getElementById('live-timer'),
    liveWpm: document.getElementById('live-wpm'),
    liveWpmPill: document.getElementById('live-wpm-pill'),
    liveAcc: document.getElementById('live-acc'),
    liveAccPill: document.getElementById('live-acc-pill'),
    wordsContainer: document.getElementById('words-container'),
    wordsWrapper: document.getElementById('words-wrapper'),
    caret: document.getElementById('caret'),
    focusOverlay: document.getElementById('focus-overlay'),
    
    resultsPanel: document.getElementById('results-panel'),
    resultWpm: document.getElementById('result-wpm'),
    resultAcc: document.getElementById('result-acc'),
    resultRaw: document.getElementById('result-raw'),
    resultErrors: document.getElementById('result-errors'),
    resultTime: document.getElementById('result-time'),
    btnResultsRestart: document.getElementById('btn-results-restart'),
    resultsChart: document.getElementById('results-chart'),
    
    dialogOverlay: document.getElementById('dialog-overlay'),
    customTextDialog: document.getElementById('custom-text-dialog'),
    customTextInput: document.getElementById('custom-text-input'),
    btnCustomCancel: document.getElementById('btn-custom-cancel'),
    btnCustomStart: document.getElementById('btn-custom-start'),
    
    themeDialog: document.getElementById('theme-dialog'),
    themeOptionsList: document.getElementById('theme-options-list'),
    btnThemeClose: document.getElementById('btn-theme-close'),
    
    historySidebar: document.getElementById('history-sidebar'),
    btnHistoryClose: document.getElementById('btn-history-close'),
    historySummary: document.getElementById('history-summary'),
    historyAvgWpm: document.getElementById('history-avg-wpm'),
    historyAvgAcc: document.getElementById('history-avg-acc'),
    historyList: document.getElementById('history-list'),
    btnClearHistory: document.getElementById('btn-clear-history')
  };

  // ==========================================
  // 3. Audio Click Synth (Web Audio API)
  // ==========================================
  let audioCtx = null;

  function initAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playClick(type = 'default') {
    if (!state.soundOn) return;
    try {
      initAudio();
      
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      
      osc.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      const now = audioCtx.currentTime;
      
      if (type === 'space') {
        // Spacebar click - deeper resonant sound
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.04);
        
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(250, now);
        filter.Q.setValueAtTime(4, now);
        
        gainNode.gain.setValueAtTime(0.12, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        
        osc.start(now);
        osc.stop(now + 0.04);
      } else if (type === 'backspace') {
        // Backspace - slightly softer and lower pitch
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, now);
        
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(140, now);
        
        gainNode.gain.setValueAtTime(0.10, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        
        osc.start(now);
        osc.stop(now + 0.03);
      } else if (type === 'complete') {
        // Pleasant chime on test complete (3-tone chord arpeggio)
        const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
        notes.forEach((freq, idx) => {
          const oscN = audioCtx.createOscillator();
          const gainN = audioCtx.createGain();
          oscN.connect(gainN);
          gainN.connect(audioCtx.destination);
          
          oscN.type = 'sine';
          oscN.frequency.setValueAtTime(freq, now + idx * 0.08);
          
          gainN.gain.setValueAtTime(0.0, now + idx * 0.08);
          gainN.gain.linearRampToValueAtTime(0.12, now + idx * 0.08 + 0.02);
          gainN.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.4);
          
          oscN.start(now + idx * 0.08);
          oscN.stop(now + idx * 0.08 + 0.4);
        });
      } else {
        // Standard tactile mechanical key click
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1000, now);
        osc.frequency.exponentialRampToValueAtTime(300, now + 0.012);
        
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(900, now);
        filter.Q.setValueAtTime(3, now);
        
        gainNode.gain.setValueAtTime(0.2, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        
        osc.start(now);
        osc.stop(now + 0.015);
      }
    } catch (e) {
      console.warn("Audio Context error: ", e);
    }
  }

  // ==========================================
  // 4. Initialization & Event Listeners
  // ==========================================
  function init() {
    // Load local storage preferences
    loadPreferences();
    
    // Create UI Theme selection elements
    buildThemeSelector();
    
    // Apply initial theme & settings
    applyTheme(state.theme);
    updateSoundButtonUI();
    
    // Set up Lucide Icons
    lucide.createIcons();
    
    // Run initial reset to load words
    resetTest();
    
    // Event listeners
    window.addEventListener('resize', updateCaretPosition);
    
    // Logo reload
    DOM.logoRefresh.addEventListener('click', (e) => { e.preventDefault(); resetTest(); });
    
    // Top nav control clicks
    DOM.btnSound.addEventListener('click', toggleSound);
    DOM.btnTheme.addEventListener('click', () => openModal(DOM.themeDialog));
    DOM.btnThemeClose.addEventListener('click', () => closeModal(DOM.themeDialog));
    
    // History panel toggling
    DOM.btnHistory.addEventListener('click', toggleHistorySidebar);
    DOM.btnHistoryClose.addEventListener('click', toggleHistorySidebar);
    DOM.btnClearHistory.addEventListener('click', clearHistory);
    
    // Mode toggles
    DOM.configMode.addEventListener('click', handleModeChange);
    DOM.configSubValues.addEventListener('click', handleSubOptionChange);
    DOM.configVocab.addEventListener('click', handleVocabChange);
    
    // Typing input handlers
    DOM.focusOverlay.addEventListener('click', focusTypingInput);
    DOM.testPanel.addEventListener('click', focusTypingInput);
    DOM.typingInput.addEventListener('blur', () => DOM.testPanel.classList.remove('focused'));
    DOM.typingInput.addEventListener('focus', () => DOM.testPanel.classList.add('focused'));
    DOM.typingInput.addEventListener('input', processInput);
    DOM.typingInput.addEventListener('keydown', processKeyDown);
    
    // Dialog actions for custom text
    DOM.btnCustomCancel.addEventListener('click', () => closeModal(DOM.customTextDialog));
    DOM.btnCustomStart.addEventListener('click', startCustomTextTest);
    DOM.dialogOverlay.addEventListener('click', closeAllModals);
    
    // Results restart
    DOM.btnResultsRestart.addEventListener('click', resetTest);

    // Global keyboard listener for ESC key & Tab+Enter restart
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        resetTest();
      }
      // Tab + Enter shortcut
      if (e.key === 'Tab') {
        // Prevent default tab behavior (losing input focus)
        e.preventDefault();
      }
      if (e.key === 'Enter' && DOM.typingInput === document.activeElement && !state.isStarted && !state.isFinished) {
        // Prevent typing enter
        e.preventDefault();
        resetTest();
      }
    });
  }

  // ==========================================
  // 5. Config Panels & Layout setup
  // ==========================================
  function handleModeChange(e) {
    if (!e.target.classList.contains('config-btn')) return;
    
    // Toggle active classes
    DOM.configMode.querySelectorAll('.config-btn').forEach(btn => btn.classList.remove('active'));
    e.target.classList.add('active');
    
    const newMode = e.target.dataset.mode;
    state.mode = newMode;
    
    // Adjust configurations panel based on mode
    if (newMode === 'time') {
      DOM.configSubOptions.style.display = 'flex';
      DOM.configSubLabel.textContent = 'time:';
      DOM.configVocabGroup.style.display = 'flex';
      
      // Rebuild options values
      buildSubValues([15, 30, 60, 120], state.timeLimit);
    } else if (newMode === 'words') {
      DOM.configSubOptions.style.display = 'flex';
      DOM.configSubLabel.textContent = 'words:';
      DOM.configVocabGroup.style.display = 'flex';
      
      buildSubValues([10, 25, 50, 100], state.wordLimit);
    } else if (newMode === 'custom') {
      DOM.configSubOptions.style.display = 'none';
      DOM.configVocabGroup.style.display = 'none';
      openModal(DOM.customTextDialog);
    }
    
    resetTest();
  }

  function handleSubOptionChange(e) {
    if (!e.target.classList.contains('config-btn')) return;
    
    DOM.configSubValues.querySelectorAll('.config-btn').forEach(btn => btn.classList.remove('active'));
    e.target.classList.add('active');
    
    const val = parseInt(e.target.dataset.val, 10);
    if (state.mode === 'time') {
      state.timeLimit = val;
    } else if (state.mode === 'words') {
      state.wordLimit = val;
    }
    
    resetTest();
  }

  function handleVocabChange(e) {
    if (!e.target.classList.contains('config-btn')) return;
    
    DOM.configVocab.querySelectorAll('.config-btn').forEach(btn => btn.classList.remove('active'));
    e.target.classList.add('active');
    
    state.activeVocab = e.target.dataset.vocab;
    resetTest();
  }

  function buildSubValues(values, currentVal) {
    DOM.configSubValues.innerHTML = '';
    values.forEach(v => {
      const btn = document.createElement('button');
      btn.className = `config-btn ${v === currentVal ? 'active' : ''}`;
      btn.dataset.val = v;
      btn.textContent = v;
      DOM.configSubValues.appendChild(btn);
    });
  }

  function startCustomTextTest() {
    const text = DOM.customTextInput.value.trim();
    if (!text) {
      alert("Please enter some text to test your typing.");
      return;
    }
    state.customText = text;
    closeModal(DOM.customTextDialog);
    resetTest();
  }

  // ==========================================
  // 6. Test Generation & Layout Core
  // ==========================================
  function resetTest() {
    // Stop timers
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    
    // Clear state variables
    state.isStarted = false;
    state.isFinished = false;
    state.currentWordIndex = 0;
    state.currentCharIndex = 0;
    state.elapsedSeconds = 0;
    state.totalKeystrokes = 0;
    state.correctKeystrokes = 0;
    state.incorrectKeystrokes = 0;
    state.chartSamples = [];
    
    // Reset inputs
    DOM.typingInput.value = '';
    
    // Clear panels
    DOM.resultsPanel.style.display = 'none';
    DOM.testPanel.style.display = 'flex';
    
    // Build and display vocab list
    generateWordsList();
    renderWords();
    
    // Set timer view
    if (state.mode === 'time') {
      state.timeLeft = state.timeLimit;
      DOM.liveTimer.textContent = state.timeLeft;
    } else if (state.mode === 'words') {
      DOM.liveTimer.textContent = `0/${state.wordLimit}`;
    } else {
      DOM.liveTimer.textContent = 'custom';
    }
    
    // Hide live stat pills during test setup
    DOM.liveWpmPill.style.visibility = 'hidden';
    DOM.liveAccPill.style.visibility = 'hidden';
    
    // Focus setting
    focusTypingInput();
    
    // Position Caret
    setTimeout(updateCaretPosition, 10);
  }

  function generateWordsList() {
    state.words = [];
    let vocabArray = [];
    
    if (state.mode === 'custom') {
      vocabArray = state.customText.split(/\s+/).filter(w => w.length > 0);
    } else {
      // Pull array list based on vocab option
      const list = window.TYPING_WORDS[state.activeVocab] || window.TYPING_WORDS.standard;
      
      // We want to generate a substantial list of words to ensure smooth typing scroll
      const listLength = state.mode === 'words' ? state.wordLimit + 10 : 120;
      for (let i = 0; i < listLength; i++) {
        const rndWord = list[Math.floor(Math.random() * list.length)];
        vocabArray.push(rndWord);
      }
    }
    
    state.words = vocabArray.map(wordText => {
      return {
        text: wordText,
        chars: wordText.split(''),
        element: null
      };
    });
  }

  function renderWords() {
    DOM.wordsWrapper.innerHTML = '';
    DOM.wordsWrapper.style.transform = 'translateY(0px)';
    
    state.words.forEach((wordObj, wIdx) => {
      const wordSpan = document.createElement('span');
      wordSpan.className = 'word';
      if (wIdx === 0) wordSpan.classList.add('active');
      
      wordObj.chars.forEach(char => {
        const charSpan = document.createElement('span');
        charSpan.className = 'char';
        charSpan.textContent = char;
        wordSpan.appendChild(charSpan);
      });
      
      DOM.wordsWrapper.appendChild(wordSpan);
      wordObj.element = wordSpan;
    });
  }

  function updateCaretPosition() {
    if (state.isFinished || state.words.length === 0) return;
    
    const activeWordObj = state.words[state.currentWordIndex];
    if (!activeWordObj || !activeWordObj.element) return;
    
    const activeWordEl = activeWordObj.element;
    const charElements = activeWordEl.querySelectorAll('.char');
    const containerRect = DOM.wordsContainer.getBoundingClientRect();
    
    let left = 0;
    let top = 0;
    
    if (state.currentCharIndex === 0) {
      // Position at start of active word
      const wordRect = activeWordEl.getBoundingClientRect();
      left = wordRect.left - containerRect.left;
      top = wordRect.top - containerRect.top + 5;
    } else if (state.currentCharIndex <= charElements.length) {
      // Position after previous character
      const prevCharEl = charElements[state.currentCharIndex - 1];
      const charRect = prevCharEl.getBoundingClientRect();
      left = charRect.right - containerRect.left;
      top = charRect.top - containerRect.top + 5;
    }
    
    DOM.caret.style.left = `${left}px`;
    DOM.caret.style.top = `${top}px`;
    
    // Dynamic monkeytype line-by-line scrolling
    const activeWordOffset = activeWordEl.offsetTop;
    const wrapperOffset = DOM.wordsWrapper.style.transform 
      ? parseInt(DOM.wordsWrapper.style.transform.replace('translateY(', '').replace('px)', ''), 10) 
      : 0;
    
    // We want the active word to ideally sit on the first or second visible line of the container.
    // Line height is ~38px. If active word offset (which is relative to parent wrapper) minus the wrapper offset
    // exceeds ~70px (which is the start of the 3rd line), we push scroll up.
    if (activeWordOffset > 40) {
      DOM.wordsWrapper.style.transform = `translateY(-${activeWordOffset - 40}px)`;
    } else {
      DOM.wordsWrapper.style.transform = `translateY(0px)`;
    }
  }

  function focusTypingInput() {
    if (state.isFinished) return;
    DOM.typingInput.focus();
    DOM.testPanel.classList.add('focused');
    DOM.caret.classList.add('blink');
  }

  // ==========================================
  // 7. Input Processing & Key Events
  // ==========================================
  function processKeyDown(e) {
    if (state.isFinished) return;
    
    // Handle Spacebar
    if (e.key === ' ') {
      e.preventDefault();
      handleSpace();
    }
    
    // Handle Backspace
    if (e.key === 'Backspace') {
      e.preventDefault();
      handleBackspace();
    }
  }

  function processInput(e) {
    if (state.isFinished) return;
    
    const value = DOM.typingInput.value;
    if (!value) return;
    
    // Extract the typed characters (handles fast multiple keystrokes)
    for (let i = 0; i < value.length; i++) {
      const char = value[i];
      if (char === ' ') {
        handleSpace();
      } else {
        handleChar(char);
      }
    }
    
    // Clear value to prevent buffer accumulation
    DOM.typingInput.value = '';
  }

  function startTest() {
    state.isStarted = true;
    state.startTime = Date.now();
    DOM.caret.classList.remove('blink');
    
    // Enable live analytics view
    DOM.liveWpmPill.style.visibility = 'visible';
    DOM.liveAccPill.style.visibility = 'visible';
    
    // Start interval
    state.timerInterval = setInterval(() => {
      state.elapsedSeconds++;
      
      // Calculate WPM and Accuracy
      const metrics = calculateMetrics();
      
      // Update Live UI
      DOM.liveWpm.textContent = Math.round(metrics.wpm);
      DOM.liveAcc.textContent = Math.round(metrics.accuracy);
      
      // Record sample for chart
      state.chartSamples.push({
        second: state.elapsedSeconds,
        wpm: Math.round(metrics.wpm),
        accuracy: Math.round(metrics.accuracy)
      });
      
      if (state.mode === 'time') {
        state.timeLeft--;
        DOM.liveTimer.textContent = state.timeLeft;
        if (state.timeLeft <= 0) {
          finishTest();
        }
      } else {
        DOM.liveTimer.textContent = `${state.currentWordIndex}/${state.wordLimit}`;
      }
    }, 1000);
  }

  function handleChar(char) {
    if (!state.isStarted && !state.isFinished) {
      startTest();
    }
    
    const activeWordObj = state.words[state.currentWordIndex];
    if (!activeWordObj) return;
    
    const activeWordEl = activeWordObj.element;
    const charElements = activeWordEl.querySelectorAll('.char');
    
    state.totalKeystrokes++;
    
    if (state.currentCharIndex < activeWordObj.chars.length) {
      // Typing within standard characters length of word
      const targetChar = activeWordObj.chars[state.currentCharIndex];
      const charEl = charElements[state.currentCharIndex];
      
      if (char === targetChar) {
        charEl.classList.add('correct');
        state.correctKeystrokes++;
        playClick('default');
      } else {
        charEl.classList.add('incorrect');
        state.incorrectKeystrokes++;
        playClick('default'); // Standard sound but visual error
      }
      state.currentCharIndex++;
    } else {
      // Extra characters beyond the word length limit (Monkeytype style)
      if (state.currentCharIndex < 25) { // Prevent massive word extension
        const extraCharSpan = document.createElement('span');
        extraCharSpan.className = 'char extra incorrect';
        extraCharSpan.textContent = char;
        activeWordEl.appendChild(extraCharSpan);
        state.incorrectKeystrokes++;
        state.currentCharIndex++;
        playClick('default');
      }
    }
    
    updateCaretPosition();
  }

  function handleSpace() {
    if (!state.isStarted) return;
    
    const activeWordObj = state.words[state.currentWordIndex];
    if (!activeWordObj) return;
    
    // Check if word typed has errors
    const activeWordEl = activeWordObj.element;
    const charsList = activeWordEl.querySelectorAll('.char');
    let hasError = false;
    
    charsList.forEach(c => {
      if (c.classList.contains('incorrect') || !c.classList.contains('correct')) {
        hasError = true;
      }
    });
    
    if (hasError) {
      activeWordEl.classList.add('error');
    }
    
    playClick('space');
    
    // Move to next word
    activeWordEl.classList.remove('active');
    state.currentWordIndex++;
    state.currentCharIndex = 0;
    
    // Check test completion (Words limit check)
    if (state.mode === 'words' && state.currentWordIndex >= state.wordLimit) {
      finishTest();
      return;
    }
    
    // Check test completion (Custom test bounds check)
    if (state.currentWordIndex >= state.words.length) {
      finishTest();
      return;
    }
    
    const nextWordObj = state.words[state.currentWordIndex];
    if (nextWordObj) {
      nextWordObj.element.classList.add('active');
    }
    
    updateCaretPosition();
  }

  function handleBackspace() {
    if (!state.isStarted) return;
    
    const activeWordObj = state.words[state.currentWordIndex];
    const activeWordEl = activeWordObj.element;
    const charElements = activeWordEl.querySelectorAll('.char');
    
    if (state.currentCharIndex > 0) {
      // Standard character deletion inside active word
      playClick('backspace');
      state.currentCharIndex--;
      
      const charEl = charElements[state.currentCharIndex];
      if (charEl.classList.contains('extra')) {
        charEl.remove();
        state.incorrectKeystrokes = Math.max(0, state.incorrectKeystrokes - 1);
      } else {
        if (charEl.classList.contains('correct')) {
          state.correctKeystrokes = Math.max(0, state.correctKeystrokes - 1);
        } else if (charEl.classList.contains('incorrect')) {
          state.incorrectKeystrokes = Math.max(0, state.incorrectKeystrokes - 1);
        }
        charEl.classList.remove('correct', 'incorrect');
      }
    } else if (state.currentWordIndex > 0) {
      // Jump back to previous word, only if it has errors (Monkeytype style)
      const prevWordObj = state.words[state.currentWordIndex - 1];
      const prevWordEl = prevWordObj.element;
      
      if (prevWordEl.classList.contains('error') || prevWordEl.querySelector('.char.incorrect')) {
        playClick('backspace');
        
        activeWordEl.classList.remove('active');
        prevWordEl.classList.add('active');
        prevWordEl.classList.remove('error'); // Clear border error state to let them retype
        
        state.currentWordIndex--;
        const prevChars = prevWordEl.querySelectorAll('.char');
        state.currentCharIndex = prevChars.length;
      }
    }
    
    updateCaretPosition();
  }

  // ==========================================
  // 8. Calculations & Reporting
  // ==========================================
  function calculateMetrics() {
    const timeElapsed = state.elapsedSeconds > 0 ? state.elapsedSeconds : 1;
    const minutes = timeElapsed / 60;
    
    // WPM calculation: (correct keystrokes / 5) / minutes
    // Each standard word is defined as 5 characters typed correctly
    const wpm = (state.correctKeystrokes / 5) / minutes;
    
    // Raw WPM: total typed keys (correct + incorrect + extra) divided by 5, divided by minutes
    const rawWpm = ((state.correctKeystrokes + state.incorrectKeystrokes) / 5) / minutes;
    
    // Accuracy calculation
    const totalTyped = state.correctKeystrokes + state.incorrectKeystrokes;
    const accuracy = totalTyped > 0 ? (state.correctKeystrokes / totalTyped) * 100 : 100;
    
    return {
      wpm: Math.max(0, wpm),
      rawWpm: Math.max(0, rawWpm),
      accuracy: Math.max(0, Math.min(100, accuracy)),
      errors: state.incorrectKeystrokes
    };
  }

  function finishTest() {
    state.isFinished = true;
    state.endTime = Date.now();
    clearInterval(state.timerInterval);
    
    // Chime chime
    playClick('complete');
    
    // Final calculations
    const duration = state.elapsedSeconds > 0 ? state.elapsedSeconds : 1;
    const metrics = calculateMetrics();
    
    // Save to Local Storage
    saveResultToHistory(metrics.wpm, metrics.accuracy);
    
    // Load and build Results Screen
    DOM.resultWpm.textContent = Math.round(metrics.wpm);
    DOM.resultAcc.textContent = `${Math.round(metrics.accuracy)}%`;
    DOM.resultRaw.textContent = Math.round(metrics.rawWpm);
    DOM.resultErrors.textContent = metrics.errors;
    DOM.resultTime.textContent = `${duration}s`;
    
    DOM.testPanel.style.display = 'none';
    DOM.resultsPanel.style.display = 'flex';
    
    // Draw analytics chart
    renderChart(duration);
  }

  // ==========================================
  // 9. Charting & Visualization
  // ==========================================
  function renderChart(duration) {
    // Destroy previous chart instance if exists
    if (state.chartInstance) {
      state.chartInstance.destroy();
    }
    
    const activeThemeObj = THEMES.find(t => t.id === state.theme) || THEMES[0];
    const accentColor = activeThemeObj.accent;
    
    // Extract labels (seconds) and data (WPM)
    const labels = state.chartSamples.map(s => s.second);
    const wpmData = state.chartSamples.map(s => s.wpm);
    const accData = state.chartSamples.map(s => s.accuracy);
    
    // Fallback if test completed too quickly (e.g. < 1 second)
    if (labels.length === 0) {
      labels.push(duration);
      wpmData.push(Math.round(calculateMetrics().wpm));
      accData.push(Math.round(calculateMetrics().accuracy));
    }
    
    const ctx = DOM.resultsChart.getContext('2d');
    
    // Setup color gradients
    const gradient = ctx.createLinearGradient(0, 0, 0, 250);
    gradient.addColorStop(0, hexToRgba(accentColor, 0.25));
    gradient.addColorStop(1, hexToRgba(accentColor, 0.01));
    
    state.chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'WPM',
            data: wpmData,
            borderColor: accentColor,
            backgroundColor: gradient,
            borderWidth: 3,
            fill: true,
            tension: 0.35,
            pointBackgroundColor: accentColor,
            pointHoverRadius: 6,
            yAxisID: 'y'
          },
          {
            label: 'Accuracy',
            data: accData,
            borderColor: '#62626e',
            borderDash: [5, 5],
            borderWidth: 1.5,
            fill: false,
            tension: 0.3,
            pointRadius: 0,
            yAxisID: 'yAcc'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false // Mute legend for minimalist feel
          },
          tooltip: {
            mode: 'index',
            intersect: false,
            backgroundColor: '#25252b',
            titleColor: '#e2e2e7',
            bodyColor: '#e2e2e7',
            borderColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            displayColors: false,
            callbacks: {
              label: function (context) {
                return `${context.dataset.label}: ${context.raw}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#62626e',
              font: { family: 'Outfit' }
            },
            title: {
              display: true,
              text: 'seconds',
              color: '#62626e'
            }
          },
          y: {
            min: 0,
            grid: {
              color: 'rgba(255,255,255,0.03)'
            },
            ticks: {
              color: '#62626e',
              font: { family: 'Outfit' }
            },
            title: {
              display: true,
              text: 'words per minute',
              color: '#62626e'
            }
          },
          yAcc: {
            min: 0,
            max: 100,
            position: 'right',
            grid: { display: false },
            ticks: {
              color: '#62626e',
              font: { family: 'Outfit' }
            },
            title: {
              display: true,
              text: 'accuracy (%)',
              color: '#62626e'
            }
          }
        }
      }
    });
  }

  function hexToRgba(hex, alpha) {
    hex = hex.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // ==========================================
  // 10. Local Storage & Theme Customization
  // ==========================================
  function saveResultToHistory(wpm, accuracy) {
    const history = JSON.parse(localStorage.getItem('flashtype_history') || '[]');
    const record = {
      timestamp: Date.now(),
      wpm: Math.round(wpm),
      accuracy: Math.round(accuracy),
      mode: state.mode === 'custom' ? 'custom' : `${state.mode} ${state.mode === 'time' ? state.timeLimit : state.wordLimit}`
    };
    history.push(record);
    // Keep max 50 records
    if (history.length > 50) history.shift();
    localStorage.setItem('flashtype_history', JSON.stringify(history));
    
    // Update active sidebar history
    renderHistoryList();
  }

  function loadPreferences() {
    state.theme = localStorage.getItem('flashtype_theme') || 'carbon';
    state.soundOn = localStorage.getItem('flashtype_sound') !== 'false';
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    localStorage.setItem('flashtype_sound', state.soundOn);
    updateSoundButtonUI();
    playClick('default');
  }

  function updateSoundButtonUI() {
    if (state.soundOn) {
      DOM.btnSound.classList.add('active');
      DOM.btnSound.innerHTML = '<i data-lucide="volume-2" style="width: 20px; height: 20px;"></i>';
    } else {
      DOM.btnSound.classList.remove('active');
      DOM.btnSound.innerHTML = '<i data-lucide="volume-x" style="width: 20px; height: 20px;"></i>';
    }
    lucide.createIcons();
  }

  function buildThemeSelector() {
    DOM.themeOptionsList.innerHTML = '';
    THEMES.forEach(t => {
      const option = document.createElement('button');
      option.className = 'btn btn-secondary';
      option.style.display = 'flex';
      option.style.justifyContent = 'space-between';
      option.style.alignItems = 'center';
      option.style.width = '100%';
      option.style.padding = '0.75rem 1.25rem';
      
      const themeLabel = document.createElement('span');
      themeLabel.textContent = t.name;
      
      const themePreview = document.createElement('span');
      themePreview.style.width = '18px';
      themePreview.style.height = '18px';
      themePreview.style.borderRadius = '50%';
      themePreview.style.backgroundColor = t.accent;
      themePreview.style.border = '2px solid rgba(255,255,255,0.2)';
      
      option.appendChild(themeLabel);
      option.appendChild(themePreview);
      
      option.addEventListener('click', () => {
        applyTheme(t.id);
        closeModal(DOM.themeDialog);
      });
      
      DOM.themeOptionsList.appendChild(option);
    });
  }

  function applyTheme(themeId) {
    // Remove all theme classes
    THEMES.forEach(t => DOM.body.classList.remove(`theme-${t.id}`));
    THEMES.forEach(t => document.documentElement.classList.remove(`theme-${t.id}`));
    
    // Add active theme class
    DOM.body.classList.add(`theme-${themeId}`);
    document.documentElement.classList.add(`theme-${themeId}`);
    
    state.theme = themeId;
    localStorage.setItem('flashtype_theme', themeId);
  }

  function toggleHistorySidebar() {
    DOM.historySidebar.classList.toggle('open');
    if (DOM.historySidebar.classList.contains('open')) {
      renderHistoryList();
    }
  }

  function renderHistoryList() {
    const history = JSON.parse(localStorage.getItem('flashtype_history') || '[]');
    DOM.historyList.innerHTML = '';
    
    if (history.length === 0) {
      DOM.historySummary.style.display = 'none';
      DOM.historyList.innerHTML = `
        <div class="empty-history">
          <i data-lucide="activity" style="width: 32px; height: 32px; opacity: 0.5;"></i>
          <span>No typing tests recorded yet!</span>
        </div>
      `;
      lucide.createIcons();
      return;
    }
    
    DOM.historySummary.style.display = 'grid';
    
    // Calculate Averages
    let totalWpm = 0;
    let totalAcc = 0;
    history.forEach(item => {
      totalWpm += item.wpm;
      totalAcc += item.accuracy;
    });
    
    const avgWpm = Math.round(totalWpm / history.length);
    const avgAcc = Math.round(totalAcc / history.length);
    
    DOM.historyAvgWpm.textContent = avgWpm;
    DOM.historyAvgAcc.textContent = `${avgAcc}%`;
    
    // Build list (showing latest first)
    const reversed = [...history].reverse();
    reversed.forEach(item => {
      const date = new Date(item.timestamp);
      const formattedDate = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
      
      const itemEl = document.createElement('div');
      itemEl.className = 'history-item';
      
      itemEl.innerHTML = `
        <div class="history-details">
          <span class="history-mode">${item.mode}</span>
          <span class="history-date">${formattedDate}</span>
        </div>
        <div class="history-metrics">
          <span class="history-wpm">${item.wpm} <span style="font-size: 0.7rem; font-weight: normal; color: var(--text-muted)">wpm</span></span>
          <span class="history-acc">${item.accuracy}%</span>
        </div>
      `;
      
      DOM.historyList.appendChild(itemEl);
    });
  }

  function clearHistory() {
    if (confirm("Are you sure you want to clear your typing history?")) {
      localStorage.removeItem('flashtype_history');
      renderHistoryList();
    }
  }

  // ==========================================
  // 11. Modal Utilities
  // ==========================================
  function openModal(modalEl) {
    DOM.dialogOverlay.style.display = 'block';
    modalEl.style.display = 'flex';
  }

  function closeModal(modalEl) {
    DOM.dialogOverlay.style.display = 'none';
    modalEl.style.display = 'none';
  }

  function closeAllModals() {
    DOM.dialogOverlay.style.display = 'none';
    DOM.customTextDialog.style.display = 'none';
    DOM.themeDialog.style.display = 'none';
  }

  // Run on page load
  window.addEventListener('DOMContentLoaded', init);

})();
