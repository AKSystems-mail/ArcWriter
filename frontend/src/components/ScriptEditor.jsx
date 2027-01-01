import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { ChevronRight, FileText, ArrowLeft, Save, Target, BrainCircuit, RefreshCw, History, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatLine } from '../utils/formatUtils';
import { paginate } from '../utils/screenplayLayout';
import StoryInsights from './StoryInsights';
import SourceMaterialDrawer from './SourceMaterialDrawer';
import HistorySidebar from './HistorySidebar';
import PricingModal from './PricingModal';
import MilestoneModal from './MilestoneModal';
import ContextualHelp from './ContextualHelp';
import { db, auth } from '../firebase';
import { doc, setDoc, getDoc, updateDoc, onSnapshot } from '../firestore';
import { IS_DEMO } from '../demo/demo';

const generateId = () => Math.random().toString(36).substr(2, 9);

// Alt + number switches the focused block's type; shown on the bottom FormatButtons.
const FORMAT_OPTIONS = [
  { type: 'Scene Heading', label: 'Slugline', key: '1' },
  { type: 'Action', label: 'Action', key: '2' },
  { type: 'Character', label: 'Character', key: '3' },
  { type: 'Dialogue', label: 'Dialogue', key: '4' },
  { type: 'Parenthetical', label: 'Parenthetical', key: '5' },
  { type: 'Act Break', label: 'Act Break', key: '6' },
];

const ScriptEditor = ({ universeId, projectId }) => {
  const navigate = useNavigate();
  const initialBlocks = [
    { id: generateId(), type: 'Scene Heading', text: 'INT. STARTING POINT - DAY' },
    { id: generateId(), type: 'Action', text: '' }
  ];
  const [blocks, setBlocks] = useState(initialBlocks);
  const [focusedBlockId, setFocusedBlockId] = useState(initialBlocks[0].id);
  const [aiFeedbackMessages, setAiFeedbackMessages] = useState([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [logicScore, setLogicScore] = useState(null);
  const [sceneDynamics, setSceneDynamics] = useState(null);
  const [hookScanResult, setHookScanResult] = useState(null); 
  const [macroAuditResult, setMacroAuditResult] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(true);
  const lastSavedBlocksRef = useRef(blocks);
  const [isSourceDrawerOpen, setIsSourceDrawerOpen] = useState(false);
  // Desktop opens with the panel docked; phones start with it closed and open it as a full-screen overlay.
  const [isInsightsDrawerOpen, setIsInsightsDrawerOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState(false);
  const [snapshots, setSnapshots] = useState([]);
  const [sourceContent, setSourceContent] = useState('');
  const [isGeneratingScene, setIsGeneratingScene] = useState(false);
  const [isMagicMenuOpen, setIsMagicMenuOpen] = useState(false);
  const [isFormatMenuOpen, setIsFormatMenuOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [isSuggestionModalOpen, setIsSuggestionModalOpen] = useState(false);
  // Textareas are keyed by page segment ("<blockId>:<part>"), not by block: a long Action or
  // Dialogue block splits across a page break into one textarea per page over the same text.
  const blockRefs = useRef({});
  const caretRef = useRef(null); // { blockId, offset } restored after the block re-splits
  const [caretTick, setCaretTick] = useState(0);
  const pages = useMemo(() => paginate(blocks), [blocks]);
  const placeCaret = useCallback((blockId, offset) => {
    caretRef.current = { blockId, offset };
    setFocusedBlockId(blockId);
    setCaretTick(t => t + 1);
  }, []);
  const saveTimerRef = useRef(null);
  // One-time hint: native textareas only select inside one block, so a drag that leaves the
  // block (or Cmd/Ctrl+A) teaches the rule once instead of silently doing a partial selection.
  const [showBlockHint, setShowBlockHint] = useState(false);
  const hintTimerRef = useRef(null);
  const hintShownRef = useRef(localStorage.getItem('aw_block_hint_seen') === '1');
  const dragRef = useRef(null);
  const offerBlockHint = useCallback(() => {
    if (hintShownRef.current) return;
    hintShownRef.current = true;
    localStorage.setItem('aw_block_hint_seen', '1');
    setShowBlockHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setShowBlockHint(false), 7000);
  }, []);
  useEffect(() => {
    const onUp = (e) => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag || drag.el.contains(e.target)) return;
      if (drag.el.selectionStart !== drag.el.selectionEnd) offerBlockHint();
    };
    document.addEventListener('mouseup', onUp);
    return () => document.removeEventListener('mouseup', onUp);
  }, [offerBlockHint]);

  // Autocomplete State
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const [universeCharacters, setUniverseCharacters] = useState([]);
  const [projectMetadata, setProjectMetadata] = useState(null);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [userProfile, setUserProfile] = useState(null);

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), (doc) => {
        setUserProfile(doc.data());
    });
    return () => unsub();
  }, []);

  const checkCredits = (cost) => {
    const credits = userProfile?.studio_credits || 0;
    const isSubscribed = userProfile?.subscription_status === 'active';
    if (!isSubscribed && credits < cost) {
        setIsPricingModalOpen(true);
        return false;
    }
    return true;
  };

  const getDocumentRef = useCallback(() => {
    return doc(db, 'universes', universeId, 'projects', projectId, 'script', 'content');
  }, [universeId, projectId]);

  const getProjectRef = useCallback(() => {
    return doc(db, 'universes', universeId, 'projects', projectId);
  }, [universeId, projectId]);

  const fetchSnapshots = useCallback(async () => {
    try {
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(`/api/script/list_snapshots/${universeId}/${projectId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
            const data = await response.json();
            setSnapshots(data);
        }
    } catch (err) {
        console.error("Failed to fetch history:", err);
    }
  }, [universeId, projectId]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const projectRef = getProjectRef();
        const docSnap = await getDoc(projectRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const cleanContent = data.source_material || data.bible_content || "No source material available.";
          setSourceContent(cleanContent);
          setUniverseCharacters(data.characters || []);
          setProjectMetadata({
            title: data.title,
            logline: data.logline,
            genre: data.genre,
            vibe: data.vibe,
            format: data.format || 'movie',
            beat_sheet: data.beat_sheet_data || data.beat_sheet
          });
          
          // Load persisted insights
          if (data.insights) {
              setLogicScore(data.insights.logic_score || null);
              setSceneDynamics(data.insights.scene_dynamics || null);
              setHookScanResult(data.insights.hook_scan_result || null);
              setMacroAuditResult(data.insights.macro_audit_result || null);
              if (data.insights.ai_feedback_messages) {
                  setAiFeedbackMessages(data.insights.ai_feedback_messages);
              }
          }
        }
      } catch (error) {
        console.error("Error loading project data:", error);
      }
    };
    fetchData();
    fetchSnapshots();
  }, [getProjectRef, fetchSnapshots]);

  const saveSnapshot = async (name = "Auto-save") => {
    try {
        const token = await auth.currentUser?.getIdToken();
        await fetch('/api/script/save_snapshot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                universe_id: universeId,
                project_id: projectId,
                blocks: blocks,
                name: name
            })
        });
        fetchSnapshots();
    } catch (err) {
        console.error("Snapshot failed:", err);
    }
  };

  const handleSaveMilestone = () => {
    setIsMilestoneModalOpen(true);
  };

  const handleRestoreSnapshot = async (snapId) => {
    if (!window.confirm("CRITICAL: This will overwrite your current script. Continue?")) return;
    
    setIsSaving(true);
    try {
        const token = await auth.currentUser?.getIdToken();
        await fetch('/api/script/restore_snapshot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                universe_id: universeId,
                project_id: projectId,
                snapshot_id: snapId
            })
        });
        window.location.reload(); 
    } catch (err) {
        alert("Restore failed.");
    } finally {
        setIsSaving(false);
    }
  };

  const saveScriptToFirestore = useCallback(async (currentBlocks) => {
    setIsSaving(true);
    setIsSaved(false);
    try {
      const sanitizedBlocks = currentBlocks.map(block => ({
        id: block.id || generateId(),
        type: block.type || "Action",
        text: block.text || ""
      }));
      const scriptRef = getDocumentRef();
      await setDoc(scriptRef, { blocks: sanitizedBlocks });
      lastSavedBlocksRef.current = sanitizedBlocks;
      setIsSaved(true);
    } catch (error) {
      console.error("Error saving script:", error);
      setIsSaved(false);
    } finally {
      setIsSaving(false);
    }
  }, [getDocumentRef]);

  const loadScriptFromFirestore = useCallback(async () => {
    try {
      const scriptRef = getDocumentRef();
      const docSnap = await getDoc(scriptRef);
      if (docSnap.exists()) {
        const loadedBlocks = docSnap.data().blocks;
        if (loadedBlocks && Array.isArray(loadedBlocks) && loadedBlocks.length > 0) {
          setBlocks(loadedBlocks);
          lastSavedBlocksRef.current = loadedBlocks;
          setIsSaved(true);
          setFocusedBlockId(loadedBlocks[0].id);
          return;
        }
      }

      // NO SCRIPT FOUND: Generate Starter Scene or Default
      if (projectMetadata) {
        setIsGeneratingScene(true);
        try {
          const token = await auth.currentUser?.getIdToken();
          const response = await fetch('/api/script/generate_starter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                universe_id: universeId,
                project_id: projectId
            })
          });
          
          if (response.ok) {
            const { blocks: starterBlocks } = await response.json();
            if (starterBlocks && starterBlocks.length > 0) {
              setBlocks(starterBlocks);
              lastSavedBlocksRef.current = starterBlocks;
              setFocusedBlockId(starterBlocks[0].id);
              saveScriptToFirestore(starterBlocks);
            }
          }
        } catch (err) {
          console.warn("Failed to generate starter scene:", err);
        } finally {
          setIsGeneratingScene(false);
        }
      }
    } catch (error) {
      console.error("Error loading script:", error);
    }
  }, [getDocumentRef, projectMetadata, universeId, projectId, saveScriptToFirestore]);

  useEffect(() => {
    if (projectMetadata) {
        loadScriptFromFirestore();
    }
  }, [loadScriptFromFirestore, projectMetadata]);

  // A textarea's scrollHeight is lines * 16px plus the font's glyph overflow (Courier Prime
  // reports +3px). Measured heights must be a whole number of 16px lines, or every block adds
  // its slack and a 54-line page grows past 11in in the editor while the PDF stays 11in.
  const slackRef = useRef(null);
  const glyphSlack = useCallback(() => {
    if (slackRef.current === null) {
      const probe = document.createElement('textarea');
      probe.className = 'script-block action';
      probe.value = 'Mg';
      probe.style.cssText = 'position:absolute;visibility:hidden;height:0;width:576px;';
      document.body.appendChild(probe);
      slackRef.current = Math.max(0, probe.scrollHeight - 16);
      probe.remove();
    }
    return slackRef.current;
  }, []);

  const resizeElements = useCallback((els) => {
    const slack = glyphSlack();
    els.forEach(el => { el.style.height = '0px'; });
    const heights = els.map(el => Math.max(16, el.scrollHeight - slack));
    els.forEach((el, i) => { el.style.height = heights[i] + 'px'; });
  }, [glyphSlack]);

  const resizeAllBlocks = useCallback(() => {
    resizeElements(Object.values(blockRefs.current).filter(Boolean));
  }, [resizeElements]);

  // Width changes (rotation, window resize) re-wrap every block: stale heights clip the last line.
  // Height-only resizes (soft keyboard, iOS URL bar) leave wrapping alone - skip them, and keep
  // the scroll position across the height=0 measure pass so typing doesn't jump.
  const lastWidthRef = useRef(typeof window !== 'undefined' ? window.innerWidth : 0);
  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      if (window.innerWidth === lastWidthRef.current) return;
      lastWidthRef.current = window.innerWidth;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const scroller = document.querySelector('[data-demo="editor"] .overflow-y-auto');
        const top = scroller ? scroller.scrollTop : 0;
        resizeAllBlocks();
        if (scroller) scroller.scrollTop = top;
      });
    };
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); cancelAnimationFrame(raf); };
  }, [resizeAllBlocks]);

  // Re-measure changed textareas after commit: measuring in onChange reads the pre-commit
  // DOM, so a freshly typed line stayed clipped until the block regained focus. Every part
  // of a changed block counts — including a part that just moved to another page.
  const prevBlocksRef = useRef([]);
  useLayoutEffect(() => {
    const prev = new Map(prevBlocksRef.current.map(b => [b.id, b]));
    prevBlocksRef.current = blocks;
    const changed = new Set(blocks
      .filter(b => { const p = prev.get(b.id); return !p || p.text !== b.text || p.type !== b.type; })
      .map(b => b.id));
    const dirty = Object.entries(blockRefs.current)
      .filter(([key, el]) => el && (changed.has(key.slice(0, key.lastIndexOf(':'))) || !el.style.height))
      .map(([, el]) => el);
    if (dirty.length) resizeElements(dirty);
  }, [blocks, resizeElements]);

  // Restore the caret after the render that may have re-split its block. Runs after the
  // measure effect so focus() scrolls against final heights.
  useLayoutEffect(() => {
    const pc = caretRef.current;
    if (!pc) return;
    caretRef.current = null;
    const parts = pages.flat().filter(s => s.id === pc.blockId);
    // Inside a part wins; then the part ending at the offset (the separator between two parts
    // belongs to neither); then the block's last part.
    const target = parts.find(s => pc.offset >= s.from && pc.offset < s.to)
      || parts.find(s => pc.offset >= s.from && pc.offset <= s.to)
      || parts[parts.length - 1];
    const el = target && blockRefs.current[target.key];
    if (!el) return;
    const pos = Math.min(pc.offset - target.from, el.value.length);
    if (document.activeElement !== el) el.focus();
    el.setSelectionRange(pos, pos);
    // Keep the caret on screen: a new block can land below the fold on a phone.
    el.scrollIntoView({ block: 'nearest' });
  }, [pages, caretTick]);

  // The webfont changes the glyph slack, so re-measure once fonts are in.
  useEffect(() => {
    document.fonts?.ready.then(() => {
      slackRef.current = null;
      resizeAllBlocks();
    });
  }, [resizeAllBlocks]);

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      // Alt+digit (not Ctrl/Cmd+digit, which browsers reserve for tab switching).
      // Match on e.code so macOS Option+digit character output still works.
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-6]$/.test(e.code)) {
        e.preventDefault();
        handleFormatChangeRef.current(FORMAT_OPTIONS[parseInt(e.code.slice(-1), 10) - 1].type);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      if (JSON.stringify(blocks) !== JSON.stringify(lastSavedBlocksRef.current)) {
        saveScriptToFirestore(blocks);
      }
    }, 2000);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [blocks, saveScriptToFirestore]);

  const updateBlock = (id, updates) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, ...updates } : b));
    setIsSaved(false);
  };

  // `value` is the text of one page segment of the block; the rest of block.text
  // (an earlier or later page's part) is untouched.
  const handleTextChange = (seg, value) => {
    const el = blockRefs.current[seg.key];
    const caret = (el?.selectionStart ?? value.length) + seg.from;
    const text = seg.text.slice(0, seg.from) + value + seg.text.slice(seg.to);
    const { text: formattedText } = formatLine(seg.type, text);
    updateBlock(seg.id, { text: formattedText });
    placeCaret(seg.id, caret);

    if (seg.type === 'Character' || seg.type === 'Scene Heading') {
      const query = value.toUpperCase();
      let matches = [];
      if (seg.type === 'Character') {
        matches = universeCharacters
          .map(c => c.name.toUpperCase())
          .filter(name => name.startsWith(query) && query.length > 0);
      } else {
        matches = Array.from(new Set(blocks
          .filter(b => b.type === 'Scene Heading' && b.id !== seg.id)
          .map(b => b.text.toUpperCase())))
          .filter(loc => loc.startsWith(query) && query.length > 0);
      }
      setAutocompleteSuggestions(matches.slice(0, 5));
      setShowAutocomplete(matches.length > 0);
      setAutocompleteIndex(0);
    } else {
      setShowAutocomplete(false);
    }
  };

  const applyAutocomplete = (suggestion) => {
    if (focusedBlockId) {
      updateBlock(focusedBlockId, { text: suggestion });
      setShowAutocomplete(false);
    }
  };

  const handleKeyDown = (e, seg) => {
    const index = seg.index;
    const block = blocks[index];
    if (showAutocomplete) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAutocompleteIndex(prev => (prev + 1) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAutocompleteIndex(prev => (prev - 1 + autocompleteSuggestions.length) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applyAutocomplete(autocompleteSuggestions[autocompleteIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setShowAutocomplete(false);
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      let nextType = 'Action';
      if (block.type === 'Scene Heading') nextType = 'Action';
      if (block.type === 'Character') nextType = 'Dialogue';
      if (block.type === 'Dialogue') nextType = 'Character';
      if (block.type === 'Parenthetical') nextType = 'Dialogue';

      const newBlock = { id: generateId(), type: nextType, text: '' };
      const newBlocks = [...blocks];
      newBlocks.splice(index + 1, 0, newBlock);
      setBlocks(newBlocks);
      setIsSaved(false);
      placeCaret(newBlock.id, 0);
    }
    if ((e.metaKey || e.ctrlKey) && e.code === 'KeyA' && blocks.length > 1) offerBlockHint();

    const atStart = e.target.selectionStart === 0 && e.target.selectionEnd === 0;
    // Top of a continuation textarea: hop to the end of the part above it, no edit.
    if (e.key === 'Backspace' && atStart && seg.from > 0) {
      e.preventDefault();
      placeCaret(seg.id, seg.from - 1);
      return;
    }
    if (e.key === 'Backspace' && atStart && block.text !== '' && index > 0) {
      e.preventDefault();
      const prevBlock = blocks[index - 1];
      const newBlocks = blocks.map((b, i) => {
        if (i === index - 1) {
          return { ...b, text: b.text + block.text };
        }
        return b;
      }).filter((b, i) => i !== index);
      setBlocks(newBlocks);
      setIsSaved(false);
      placeCaret(prevBlock.id, prevBlock.text.length);
    }
    if (e.key === 'Backspace' && block.text === '' && blocks.length > 1) {
      e.preventDefault();
      const newBlocks = blocks.filter(b => b.id !== block.id);
      setBlocks(newBlocks);
      setIsSaved(false);
      const target = index > 0 ? blocks[index - 1] : newBlocks[0];
      placeCaret(target.id, target.text.length);
    }
    if (e.key === 'Delete' && block.text === '' && blocks.length > 1) {
      e.preventDefault();
      const target = blocks[index + 1] || blocks[index - 1];
      setBlocks(blocks.filter(b => b.id !== block.id));
      setIsSaved(false);
      placeCaret(target.id, 0);
    }
  };

  const handleFormatChange = (newFormat) => {
    if (focusedBlockId) {
      setBlocks(prev => prev.map(b => {
        if (b.id === focusedBlockId) {
          const { text: formattedText } = formatLine(newFormat, b.text);
          return { ...b, type: newFormat, text: formattedText };
        }
        return b;
      }));
      setIsSaved(false);
    }
  };

  const handleFormatChangeRef = useRef(handleFormatChange);
  handleFormatChangeRef.current = handleFormatChange;

  const handleInsertSourceMaterial = (text) => {
    const newBlock = { id: generateId(), type: 'Action', text: text };
    const newBlocks = [...blocks];
    let insertIndex = blocks.length;
    if (focusedBlockId) {
      const index = blocks.findIndex(b => b.id === focusedBlockId);
      if (index !== -1) insertIndex = index + 1;
    }
    newBlocks.splice(insertIndex, 0, newBlock);
    setBlocks(newBlocks);
    setIsSaved(false);
  };

  const handleSuggestDialogue = async () => {
    if (!checkCredits(2)) return; // Suggest dialogue costs 2 credits
    setIsMagicMenuOpen(false);
    setIsGeneratingScene(true);
    try {
      const projectRef = getProjectRef();
      const projectSnap = await getDoc(projectRef);
      const projectData = projectSnap.exists() ? projectSnap.data() : {};
      const beatSheet = projectData.beat_sheet || {};
      const characterNames = (projectData.characters || []).map(char => char.name || 'Unknown');
      const context = blocks.slice(-15).map(b => b.text).join('\n').slice(-2000);
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/script/suggest_dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ 
          context_lines: context,
          genre: projectData.genre || "Drama",
          style: projectData.vibe || "Modern",
          beat_context: JSON.stringify(beatSheet),
          characters: characterNames
        })
      });
      if (!response.ok) throw new Error('Failed to get suggestion');
      const data = await response.json();
      const newSuggestions = Array.isArray(data) ? data : data.suggestions || [];
      if (newSuggestions.length > 0) {
        setSuggestions(newSuggestions);
        setIsSuggestionModalOpen(true);
      }
    } catch (error) {
      console.error('Error:', error);
      alert('Dialogue suggestion failed.');
    } finally {
      setIsGeneratingScene(false);
    }
  };

  const handleInsertSuggestion = (text) => {
    const newBlock = { id: generateId(), type: 'Dialogue', text: text };
    const newBlocks = [...blocks];
    let insertIndex = blocks.length;
    if (focusedBlockId) {
      const index = blocks.findIndex(b => b.id === focusedBlockId);
      if (index !== -1) insertIndex = index + 1;
    }
    newBlocks.splice(insertIndex, 0, newBlock);
    setBlocks(newBlocks);
    setIsSaved(false);
    setIsSuggestionModalOpen(false);
    setSuggestions([]);
  };

  const handleMagicWand = async () => {
    if (!checkCredits(5)) return; // Generate scene costs 5 credits
    setIsMagicMenuOpen(false);
    setIsGeneratingScene(true);
    try {
      const projectRef = getProjectRef();
      const projectSnap = await getDoc(projectRef);
      if (!projectSnap.exists()) throw new Error('Project not found');
      const projectData = projectSnap.data();
      const beatSheet = projectData.beat_sheet || {};
      const characterNames = (projectData.characters || []).map(char => char.name || 'Unknown');
      const existingScriptContext = blocks.map(b => b.text).join('\n').slice(-2000);
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/script/generate_scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          beat_context: JSON.stringify(beatSheet),
          characters: characterNames,
          game_theory_type: "Prisoner's Dilemma",
          existing_script: existingScriptContext
        })
      });
      if (!response.ok) throw new Error('Failed');
      const data = await response.json();
      const generatedBlocks = (data.blocks || []).map(block => ({
        id: generateId(),
        type: block.type || 'Action',
        text: block.text || ""
      }));
      if (generatedBlocks.length > 0) {
        setBlocks(prev => [...prev, ...generatedBlocks]);
        setIsSaved(false);
      }
    } catch (error) {
      console.error('Error:', error);
      alert(`Draft Assist failed: ${error.message}`);
    } finally {
      setIsGeneratingScene(false);
    }
  };

  const handleHookScan = async () => {
    if (!checkCredits(10)) return; // Hook scan costs 10 credits
    setIsAnalyzing(true);
    setHookScanResult(null);
    const scriptText = blocks.slice(0, 600).map(block => block.text).join('\n');
    try {
      const projectRef = getProjectRef();
      const projectSnap = await getDoc(projectRef);
      const projectData = projectSnap.exists() ? projectSnap.data() : {};
      const genre = projectData.genre || "Drama";
      const format = projectData.format || "movie";
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/script/hook_scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ script_text: scriptText, genre, format }),
      });
      if (!response.ok) throw new Error('Hook Scan Failed');
      const data = await response.json();
      setHookScanResult(data);
      
      // PERSIST: Save to Firestore
      await updateDoc(projectRef, {
          'insights.hook_scan_result': data
      });
    } catch (error) {
      console.error("Error:", error);
      alert("Gatekeeper Audit failed. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleMacroAudit = async () => {
    if (!checkCredits(10)) return; // Macro audit costs 10 credits
    setIsAnalyzing(true);
    setMacroAuditResult(null);
    const fullScriptText = blocks.map(block => block.text).join('\n');
    try {
      const token = await auth.currentUser?.getIdToken();
      const format = projectMetadata?.format || "movie";
      const response = await fetch('/api/script/macro_audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ 
            full_script: fullScriptText, 
            universe_id: universeId, 
            project_id: projectId,
            format: format
        }),
      });
      if (!response.ok) throw new Error('Macro Audit Failed');
      const data = await response.json();
      
      // Basic validation to ensure we have at least some data to display
      if (!data && IS_DEMO) {
          // Demo: no saved macro audit for this project yet — leave the panel idle.
          setMacroAuditResult(null);
          return;
      }
      if (!data || (!data.structural_integrity_score && !data.full_audit_report)) {
          throw new Error('Audit engine returned empty results. Try adding more content.');
      }
      
      setMacroAuditResult(data);
      
      // PERSIST: Save to Firestore
      const projectRef = getProjectRef();
      await updateDoc(projectRef, {
          'insights.macro_audit_result': data
      });
    } catch (error) {
      console.error("Error:", error);
      alert("Structural Audit failed. Ensure script is long enough.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAnalyzeSceneRequest = useCallback(async (persona) => {
    if (!checkCredits(1)) return; // AI Critique costs 1 credit
    setIsAnalyzing(true);
    setLogicScore(null);
    if (!isSaved) await saveScriptToFirestore(blocks);
    let relevantBlocks = [];
    const focusedIndex = blocks.findIndex(b => b.id === focusedBlockId);
    if (focusedIndex !== -1) {
      let start = focusedIndex;
      while (start > 0 && blocks[start].type !== 'Scene Heading') start--;
      let end = focusedIndex + 1;
      while (end < blocks.length && blocks[end].type !== 'Scene Heading') end++;
      relevantBlocks = blocks.slice(start, end);
    } else {
      relevantBlocks = blocks.slice(-50);
    }
    const sceneText = relevantBlocks.map(block => block.text).join('\n');
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ persona, scene_text: sceneText, universe_name: universeId, project_id: projectId }),
      });
      if (!response.ok) throw new Error('Failed');
      const data = await response.json();
      const newFeedback = [...aiFeedbackMessages, `[AI] ${data.critique}`];
      setAiFeedbackMessages(newFeedback);
      setLogicScore(data.score);
      if (data.tension_curve) setSceneDynamics(data);
      
      // PERSIST: Save to Firestore
      const projectRef = getProjectRef();
      await updateDoc(projectRef, {
          'insights.logic_score': data.score,
          'insights.scene_dynamics': data.tension_curve ? data : null,
          'insights.ai_feedback_messages': newFeedback
      });
    } catch (error) {
      console.error("Error:", error);
      setAiFeedbackMessages((prev) => [...prev, `[ERROR] Analysis failed.`]);
    } finally {
      setIsAnalyzing(false);
    }
  }, [blocks, focusedBlockId, isSaved, saveScriptToFirestore, universeId, projectId]);

  const renderPages = () => {
    return pages.map((segments, pageIndex) => (
      <div key={pageIndex} className="script-page relative mb-8 shadow-2xl border-b-2 border-dashed border-gray-200">
        {pageIndex > 0 && (
          <div className="absolute top-[0.5in] right-[1in] text-black/20 text-xs font-mono select-none">{pageIndex + 1}.</div>
        )}
        {segments.map((seg) => {
          const { className } = formatLine(seg.type, seg.text);
          const isActBreak = seg.type === 'Act Break';
          const firstPart = seg.from === 0;

          return (
            <div key={seg.key} className="relative group/block">
              {seg.cue && seg.cue.map((line, i) => (
                <div key={i} className="script-synth character select-none">{line.toUpperCase()}</div>
              ))}
              <textarea
                ref={el => { blockRefs.current[seg.key] = el; }}
                value={seg.value}
                onChange={(e) => handleTextChange(seg, e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, seg)}
                onMouseDown={(e) => { dragRef.current = { el: e.currentTarget }; }}
                onFocus={() => {
                  setFocusedBlockId(seg.id);
                  setShowAutocomplete(false);
                }}
                autoCapitalize={seg.type === 'Character' || seg.type === 'Scene Heading' || isActBreak ? 'characters' : 'sentences'}
                autoCorrect={seg.type === 'Character' || seg.type === 'Scene Heading' ? 'off' : 'on'}
                spellCheck={seg.type !== 'Character' && seg.type !== 'Scene Heading'}
                enterKeyHint="next"
                className={`${className} ${isActBreak ? 'text-center font-bold' : ''} ${seg.gap ? '' : 'script-nogap'} script-block resize-none overflow-hidden bg-transparent focus:outline-none focus:bg-arc-teal/[0.03] transition-colors`}
                placeholder={!firstPart ? '' : seg.type === 'Scene Heading' ? 'INT. LOCATION - TIME' : isActBreak ? 'END OF ACT ONE' : ''}
              />
              {seg.more && <div className="script-synth dialogue script-more select-none">(MORE)</div>}
              {showAutocomplete && focusedBlockId === seg.id && (
                <div className="absolute left-0 top-full z-[100] w-64 bg-gray-900 border border-arc-teal rounded-lg shadow-2xl overflow-hidden animate-fade-in">
                  {autocompleteSuggestions.map((s, idx) => (
                    <button
                      key={s}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyAutocomplete(s)}
                      onMouseEnter={() => setAutocompleteIndex(idx)}
                      className={`w-full text-left p-3 text-xs font-bold uppercase tracking-widest transition-colors ${idx === autocompleteIndex ? 'bg-arc-teal text-black' : 'text-white hover:bg-gray-800'}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    ));
  };

  const activeFormat = blocks.find(b => b.id === focusedBlockId)?.type || 'Action';

  return (
    <div data-demo="editor" className="flex h-[calc(100dvh-var(--aw-top,0px))] bg-black overflow-hidden selection:bg-arc-teal/30 font-sans">
      <PricingModal 
        isOpen={isPricingModalOpen} 
        onClose={() => setIsPricingModalOpen(false)} 
      />
      <MilestoneModal
        isOpen={isMilestoneModalOpen}
        onClose={() => setIsMilestoneModalOpen(false)}
        onConfirm={(name) => saveSnapshot(name)}
      />
      <div className="hidden md:flex h-full shrink-0">
        <SourceMaterialDrawer isOpen={isSourceDrawerOpen} onToggle={() => setIsSourceDrawerOpen(!isSourceDrawerOpen)} content={sourceContent} onInsert={handleInsertSourceMaterial} />
      </div>
      {isSourceDrawerOpen && (
        <div className="md:hidden fixed inset-x-0 bottom-0 top-[var(--aw-top,0px)] z-[160]">
          <SourceMaterialDrawer isOpen onToggle={() => setIsSourceDrawerOpen(false)} content={sourceContent} onInsert={handleInsertSourceMaterial} />
        </div>
      )}
      
      <div className="flex-1 flex flex-col min-w-0 border-r border-white/5">
        <div className="h-14 md:h-16 bg-[#050505] border-b border-white/5 flex items-center justify-between gap-2 px-3 md:px-8 z-50 shadow-2xl">
          <div className="flex items-center gap-2 md:gap-6 min-w-0">
            <div className="flex items-center gap-2 md:gap-4 group cursor-pointer shrink-0" onClick={() => navigate('/dashboard')}>
                <img src="/ArcWriter_logo.png" alt="ArcWriter" className="h-6 opacity-80 group-hover:opacity-100 transition-opacity" />
                <div className="hidden sm:block h-4 w-px bg-gray-800"></div>
                <span className="hidden sm:inline text-[10px] font-black uppercase tracking-[0.4em] text-white group-hover:text-arc-teal transition-colors">Studio</span>
                <ContextualHelp sectionId="SCRIPT_EDITOR" className="sm:ml-2" />
                </div>
                <div className="hidden sm:block h-4 w-px bg-gray-800"></div>
                <div className="flex items-center gap-2 md:gap-4">
                <button
                onClick={() => navigate(`/project/${projectId}/beat-sheet`, { state: { project_id: projectId, universe_id: universeId } })}
                className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-white hover:text-arc-teal transition-all group"
                >
                <Target className="w-3.5 h-3.5 text-arc-orange group-hover:scale-110 transition-transform" />
                <span className="hidden sm:inline">Blueprint</span>
                </button>
                <div className="hidden sm:block h-4 w-px bg-gray-800"></div>
                <button
                onClick={() => setIsHistoryOpen(!isHistoryOpen)}
                aria-label="Time Machine"
                className={`flex items-center gap-2 p-1.5 -m-1.5 md:p-0 md:m-0 text-[9px] font-black uppercase tracking-[0.2em] transition-all group ${isHistoryOpen ? 'text-arc-teal' : 'text-white hover:text-arc-teal'}`}
                >

                <History className="w-3.5 h-3.5 group-hover:rotate-[-45deg] transition-transform" />
                <span className="hidden sm:inline">Time Machine</span>
              </button>
              <div className="hidden sm:block md:hidden h-4 w-px bg-gray-800"></div>
              <button
                onClick={() => setIsSourceDrawerOpen(o => !o)}
                aria-label="Source material"
                className={`md:hidden flex items-center p-1.5 -m-1.5 transition-colors ${isSourceDrawerOpen ? 'text-arc-orange' : 'text-white hover:text-arc-orange'}`}
              >
                <FileText className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-6 shrink-0">
            {!IS_DEMO && (<button 
                onClick={() => navigate('/billing')}
                className="hidden md:flex items-center gap-2 px-4 py-2 hover:bg-arc-teal/10 rounded-full border border-arc-teal/20 transition-all text-arc-teal hover:text-white"
            >
                <CreditCard className="w-3 h-3" />
                <span className="text-[9px] font-black uppercase tracking-widest">Upgrade Plan</span>
            </button>)}
            <div className="flex flex-col items-end">
                <span className={`text-[8px] font-black uppercase tracking-widest ${isSaved ? 'text-gray-700' : 'text-arc-orange animate-pulse'}`}>
                    {isSaving ? 'Synchronizing...' : isSaved ? 'Asset Integrity: Verified' : 'Unsaved Changes'}
                </span>
            </div>
            <button onClick={() => saveScriptToFirestore(blocks)} className="p-2.5 bg-white/5 border border-white/10 hover:bg-arc-teal hover:text-white rounded-sm text-arc-teal transition-all shadow-xl">
                <Save className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto [scrollbar-gutter:stable] p-3 md:p-12 bg-[#0a0a0a] flex flex-col items-center custom-scrollbar relative">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white/[0.02] via-transparent to-transparent pointer-events-none"></div>
            {renderPages()}
            <div className="h-64"></div>
        </div>

        <div className="h-16 md:h-24 pb-[env(safe-area-inset-bottom)] bg-[#050505] border-t border-white/5 flex items-center justify-between gap-2 px-3 md:px-10 z-50 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
          <div className="hidden md:flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1 py-1 md:py-0">
            {FORMAT_OPTIONS.map(({ type, label, key }) => (
              <FormatButton key={type} label={label} shortcut={key} isActive={activeFormat === type} onClick={() => handleFormatChange(type)} />
            ))}
          </div>

          {/* Phone: one chip that opens the block-type picker above the bar (the strip needs a keyboard) */}
          {isFormatMenuOpen && (
            <div className="fixed inset-0 z-[105]" onPointerDown={(e) => { e.preventDefault(); setIsFormatMenuOpen(false); }} />
          )}
          <div className="relative md:hidden flex-1 min-w-0">
            <button
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => setIsFormatMenuOpen(o => !o)}
              aria-label="Block format"
              aria-expanded={isFormatMenuOpen}
              className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-arc-teal/40 bg-white/5 text-[9px] font-black uppercase tracking-[0.1em] text-white"
            >
              {FORMAT_OPTIONS.find(f => f.type === activeFormat)?.label || activeFormat}
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isFormatMenuOpen ? '-rotate-90' : 'rotate-90'}`} />
            </button>
            {isFormatMenuOpen && (
              <div className="absolute bottom-full left-0 mb-2 w-44 bg-gray-900 border border-arc-teal/40 rounded-sm shadow-2xl overflow-hidden z-[110]">
                {FORMAT_OPTIONS.map(({ type, label }) => (
                  <button
                    key={type}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => { handleFormatChange(type); setIsFormatMenuOpen(false); }}
                    className={`w-full text-left px-4 py-3 text-[10px] font-black uppercase tracking-[0.2em] transition-colors ${activeFormat === type ? 'bg-arc-teal text-black' : 'text-white hover:bg-white/5'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative shrink-0">
            <button 
                onClick={() => {
                    if (isMagicMenuOpen || isSuggestionModalOpen) {
                        setIsMagicMenuOpen(false);
                        setIsSuggestionModalOpen(false);
                    } else {
                        setIsFormatMenuOpen(false);
                        setIsMagicMenuOpen(true);
                    }
                }} 
                disabled={isGeneratingScene} 
                className="group px-3 md:px-10 py-2.5 md:py-4 bg-white hover:bg-purple-600 text-black hover:text-white font-black text-[10px] uppercase tracking-[0.2em] md:tracking-[0.4em] transition-all duration-500 rounded-sm flex items-center gap-2 md:gap-4 shadow-2xl shadow-white/5 disabled:opacity-50 whitespace-nowrap"
            >
                {isGeneratingScene ? <RefreshCw className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4 group-hover:scale-110 transition-transform" />}
                {isGeneratingScene ? 'Analyzing...' : 'Draft Assist'}
                <ChevronRight className={`w-4 h-4 transition-transform duration-500 ${isMagicMenuOpen ? 'rotate-90' : ''}`} />
            </button>

            {isMagicMenuOpen && (
              <div className="absolute bottom-full mb-6 right-0 w-72 bg-black border border-white/10 rounded-sm shadow-[0_0_50px_rgba(0,0,0,0.8)] overflow-hidden animate-fade-in z-50">
                <button onClick={handleMagicWand} className="w-full text-left p-6 hover:bg-purple-600/10 text-white text-[10px] font-black uppercase tracking-[0.3em] border-b border-white/5 transition-all flex items-center justify-between group">
                    Auto-Draft Scene <ChevronRight className="w-3 h-3 text-gray-700 group-hover:translate-x-1 transition-transform" />
                </button>
                <button onClick={handleSuggestDialogue} className="w-full text-left p-6 hover:bg-purple-600/10 text-white text-[10px] font-black uppercase tracking-[0.3em] transition-all flex items-center justify-between group">
                    Suggest Dialogue <ChevronRight className="w-3 h-3 text-gray-700 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            )}

            {isSuggestionModalOpen && (
               <div className="absolute bottom-full mb-6 right-0 w-[min(400px,calc(100vw-5.5rem))] bg-black border border-arc-teal/30 rounded-sm shadow-[0_0_60px_rgba(45,212,191,0.1)] overflow-hidden z-[60] p-8 flex flex-col gap-4">
                  <div className="text-arc-teal text-[10px] font-black uppercase tracking-[0.4em] mb-4 border-b border-white/5 pb-4">Dialogue Variants</div>
                  {suggestions.map((option, idx) => (
                    <button 
                        key={idx} 
                        onClick={() => handleInsertSuggestion(option)} 
                        className="text-left p-5 bg-[#080808] hover:bg-arc-teal/5 border border-white/5 hover:border-arc-teal/30 rounded-sm transition-all text-sm text-gray-300 font-light italic leading-relaxed group"
                    >
                        "{option}"
                    </button>
                  ))}
                  <button onClick={() => setIsSuggestionModalOpen(false)} className="mt-4 text-[9px] text-white/70 hover:text-arc-teal uppercase font-black tracking-widest transition-colors">Discard Suggestions</button>
               </div>
            )}
          </div>
        </div>
      </div>

      <StoryInsights 
        onAnalyzeScene={handleAnalyzeSceneRequest} 
        onHookScan={handleHookScan} 
        onMacroAudit={handleMacroAudit}
        messages={aiFeedbackMessages} 
        isAnalyzing={isAnalyzing} 
        hookScanResult={hookScanResult} 
        macroAuditResult={macroAuditResult}
        score={logicScore} 
        dynamics={sceneDynamics} 
        totalLines={blocks.length} 
        isSaving={isSaving} 
        isSaved={isSaved}
        isOpen={isInsightsDrawerOpen}
        onToggle={() => setIsInsightsDrawerOpen(!isInsightsDrawerOpen)}
        format={projectMetadata?.format || 'movie'}
      />

      <HistorySidebar 
        isOpen={isHistoryOpen} 
        onToggle={() => setIsHistoryOpen(false)} 
        snapshots={snapshots} 
        onRestore={handleRestoreSnapshot}
        onSaveMilestone={handleSaveMilestone}
        isSaving={isSaving}
      />

      {showBlockHint && (
        <div role="status" className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[300] max-w-md px-5 py-3 rounded-sm bg-[#111] border border-arc-teal/40 text-white text-[11px] font-medium shadow-2xl animate-fade-in">
          Screenplay text is split into blocks — select, copy, or delete one block at a time.
        </div>
      )}
    </div>
  );
};

const FormatButton = ({ label, shortcut, isActive, onClick }) => (
  <button
    onMouseDown={(e) => { e.preventDefault(); onClick(); }}
    title={`${label} (Alt+${shortcut})`}
    aria-keyshortcuts={`Alt+${shortcut}`}
    className={`flex flex-col items-center gap-1.5 px-3 md:px-5 py-2 md:py-2.5 shrink-0 rounded-sm font-black text-[9px] uppercase tracking-[0.1em] md:tracking-[0.2em] transition-all duration-500 border ${isActive ? 'bg-arc-teal border-arc-teal text-black shadow-glow' : 'bg-transparent border-white/5 text-white/70 hover:text-arc-teal hover:border-white/20'}`}
  >
    <span>{label}</span>
    <kbd className={`hidden md:block px-1.5 py-0.5 rounded-sm border font-mono text-[10px] font-bold leading-none tracking-normal ${isActive ? 'border-black/30 bg-black/10 text-black' : 'border-white/20 bg-white/5 text-white/60'}`}>Alt+{shortcut}</kbd>
  </button>
);

export default ScriptEditor;
