import React, { useState, useRef, useEffect } from 'react';
import { Download, Copy, ArrowLeft, RefreshCw, FileText, CheckCircle, Edit3, MessageSquare, Send, X, Loader2, Users } from 'lucide-react';
import { Run, ProviderConfig } from '../types';
import { SynthesisResult } from '../lib/synthesis';
import { generateContent } from '../lib/api';
import ReactMarkdown from 'react-markdown';

interface ArtifactViewerProps {
  run: Partial<Run>;
  synthesis: SynthesisResult;
  config: ProviderConfig;
  onBack: () => void;
  onRetryFailed: () => void;
}

export default function ArtifactViewer({ run, synthesis, config, onBack, onRetryFailed }: ArtifactViewerProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'view' | 'edit' | 'debate'>('view');
  const [content, setContent] = useState(synthesis.content);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  
  const [chatHistory, setChatHistory] = useState<{role: 'user' | 'assistant', content: string}[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isAssistantTyping, setIsAssistantTyping] = useState(false);
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // Debate State
  const [debateLog, setDebateLog] = useState<{speaker: string, role: string, message: string, color: string, bg?: string, border?: string}[]>([]);
  const [isDebating, setIsDebating] = useState(false);
  const debateEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isAssistantTyping]);

  useEffect(() => {
    debateEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [debateLog, isDebating]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  const startDebate = async () => {
    if (isDebating) return;
    setActiveTab('debate');
    setIsDebating(true);
    setDebateLog([]);

    const personas = [
      { name: "The Critic", role: "Identifying flaws, missing context, and logical fallacies.", color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20" },
      { name: "The Visionary", role: "Defending the broader vision, connecting dots, and expanding ideas.", color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/20" },
      { name: "The Pragmatist", role: "Finding actionable middle-ground, summarizing takeaways, and keeping the debate grounded.", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20" }
    ];

    let currentLog: {speaker: string, role: string, message: string, color: string, bg?: string, border?: string}[] = [];
    
    // Announce debate start
    setDebateLog([{ speaker: "System", role: "Moderator", message: "Starting live peer-review debate on the generated artifact...", color: "text-zinc-400" }]);

    for (let round = 1; round <= 2; round++) {
      for (const persona of personas) {
        if (!isDebating) break;
        
        try {
          const debateHistoryContext = currentLog.map(l => `${l.speaker}: ${l.message}`).join("\n\n");
          
          const systemPrompt = `You are participating in a live peer-review debate over a generated document.
Your persona: ${persona.name}
Your role in this debate: ${persona.role}

CURRENT DOCUMENT:
${content.substring(0, 8000)}

PREVIOUS DEBATE HISTORY:
${debateHistoryContext || "None yet. You are the first to speak."}

INSTRUCTIONS:
Provide your next argument, critique, or defense based strictly on your persona. Be concise (1-2 paragraphs), passionate, and directly address the document or the other speakers. Do not break character.`;

          const response = await generateContent(
            config.provider_name,
            config.api_key,
            config.selected_model || "",
            [{ role: "system", content: systemPrompt }, { role: "user", content: "State your argument now." }],
            { temperature: 0.7 },
            config.custom_url
          );

          const newEntry = { speaker: persona.name, role: persona.role, message: response, color: persona.color, bg: persona.bg, border: persona.border };
          currentLog = [...currentLog, newEntry];
          setDebateLog(prev => [...prev, newEntry]);
          
          // Artificial delay for reading
          await new Promise(r => setTimeout(r, 2000));
        } catch (e: any) {
           setDebateLog(prev => [...prev, { speaker: "System", role: "Error", message: `Debate interrupted: ${e.message}`, color: "text-red-500" }]);
           break;
        }
      }
    }
    
    setIsDebating(false);
    setDebateLog(prev => [...prev, { speaker: "System", role: "Moderator", message: "Debate concluded.", color: "text-zinc-400" }]);
  };
  
  const handleDownload = () => {
    let mimeType = 'text/plain';
    let extension = 'txt';
    
    if (run.output_format === 'markdown') { mimeType = 'text/markdown'; extension = 'md'; }
    if (run.output_format === 'json') { mimeType = 'application/json'; extension = 'json'; }
    if (run.output_format === 'csv') { mimeType = 'text/csv'; extension = 'csv'; }
    
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swarm-artifact-${Date.now()}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isAssistantTyping) return;
    
    const userMsg = chatInput.trim();
    setChatInput('');
    setChatHistory(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsAssistantTyping(true);
    
    try {
      const systemPrompt = `You are a helpful AI artifact editor assistant.
The current artifact generated by the swarm is provided below.
The user may ask you questions about it, or ask you to rewrite or modify it.

CURRENT ARTIFACT CONTENT:
<CURRENT_ARTIFACT>
${content}
</CURRENT_ARTIFACT>

CRITICAL INSTRUCTIONS:
If the user asks you to modify, rewrite, or append to the artifact in any way, you MUST output the completely revised artifact inside <UPDATED_DOCUMENT> tags. 
For example:
<UPDATED_DOCUMENT>
[Entire new content here, preserving formatting]
</UPDATED_DOCUMENT>

If you are just answering a question or providing feedback, respond normally without the tags.`;

      const messages = [
        { role: 'system', content: systemPrompt },
        ...chatHistory.map(m => ({ role: m.role, content: m.content })),
        { role: 'user', content: userMsg }
      ];

      const response = await generateContent(
        config.provider_name,
        config.api_key,
        config.selected_model || "",
        messages,
        { temperature: 0.5 },
        config.custom_url
      );

      const updatedDocMatch = response.match(/<UPDATED_DOCUMENT>([\s\S]*?)<\/UPDATED_DOCUMENT>/);
      
      if (updatedDocMatch) {
        setContent(updatedDocMatch[1].trim());
        const assistantReply = response.replace(/<UPDATED_DOCUMENT>[\s\S]*?<\/UPDATED_DOCUMENT>/, '').trim() || 'I have updated the document as requested.';
        setChatHistory(prev => [...prev, { role: 'assistant', content: assistantReply }]);
      } else {
        setChatHistory(prev => [...prev, { role: 'assistant', content: response }]);
      }
      
    } catch (err: any) {
      setChatHistory(prev => [...prev, { role: 'assistant', content: `Error: ${err.message}` }]);
    } finally {
      setIsAssistantTyping(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-140px)] gap-6">
      <div className={`flex-1 space-y-6 flex flex-col transition-all duration-300 ${isAssistantOpen ? 'w-2/3 max-w-[66%]' : 'w-full'}`}>
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={onBack}
              className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h2 className="text-xl font-medium tracking-tight">Final Artifact</h2>
              <div className="flex items-center gap-4 text-xs text-zinc-400 mt-1">
                <span>Synthesized in {(synthesis.latency_ms / 1000).toFixed(2)}s</span>
                <span className="text-emerald-400">{synthesis.accepted_workers.length} Workers</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex bg-zinc-900 border border-zinc-800 rounded-lg p-1 mr-2">
              <button 
                onClick={() => setActiveTab('view')}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${activeTab === 'view' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                View
              </button>
              <button 
                onClick={() => setActiveTab('edit')}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${activeTab === 'edit' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Edit
              </button>
              <button 
                onClick={() => setActiveTab('debate')}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors flex items-center gap-2 ${activeTab === 'debate' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:text-white'}`}
              >
                <Users size={14} />
                Debate
              </button>
            </div>
            
            <button 
              onClick={() => setIsAssistantOpen(!isAssistantOpen)}
              className={`px-4 py-2 border rounded-lg text-sm transition-colors flex items-center gap-2 ${isAssistantOpen ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'}`}
            >
              <MessageSquare size={14} />
              AI Assistant
            </button>

            <button 
              onClick={handleCopy}
              className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-sm text-zinc-300 hover:text-white transition-colors flex items-center gap-2"
            >
              {copied ? <CheckCircle size={14} className="text-emerald-400" /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            
            <button 
              onClick={handleDownload}
              className="px-6 py-2 bg-white text-black font-medium rounded-lg hover:bg-zinc-200 transition-all flex items-center gap-2"
            >
              <Download size={16} />
              Download
            </button>
          </div>
        </div>

        <div className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden flex flex-col">
          <div className="bg-zinc-900/50 border-b border-zinc-800 p-2 flex items-center gap-2">
             <FileText size={14} className="text-zinc-500" />
             <span className="text-xs text-zinc-400 uppercase tracking-wider">{run.output_format} output</span>
          </div>
          
          <div className="flex-1 overflow-y-auto relative p-6">
            {activeTab === 'edit' ? (
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full h-full bg-transparent text-sm text-zinc-200 font-mono resize-none focus:outline-none"
              />
            ) : activeTab === 'debate' ? (
              <div className="flex flex-col h-full">
                {!isDebating && debateLog.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center">
                    <Users size={48} className="text-indigo-400/50 mb-4" />
                    <h3 className="text-xl font-medium text-white mb-2">Initiate Peer Review Debate</h3>
                    <p className="text-zinc-400 max-w-md mb-6">Watch an autonomous panel of AI personas organically critique, defend, and iterate on this artifact in real-time to uncover hidden flaws and improvements.</p>
                    <button onClick={startDebate} className="px-6 py-3 bg-indigo-500 hover:bg-indigo-600 text-white font-medium rounded-lg transition-colors shadow-lg shadow-indigo-500/20">
                      Start Live Debate
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto space-y-6 pb-20">
                    {debateLog.map((log, i) => (
                      <div key={i} className={`flex flex-col animate-in slide-in-from-bottom-4 ${log.speaker === 'System' ? 'items-center text-center' : 'items-start'}`}>
                        {log.speaker === 'System' ? (
                          <div className="px-4 py-2 bg-zinc-900 rounded-full text-xs text-zinc-500 font-medium">
                            {log.message}
                          </div>
                        ) : (
                          <div className={`max-w-[85%] rounded-xl p-5 border ${log.bg as string} ${log.border as string}`}>
                            <div className="flex items-center gap-2 mb-2">
                              <span className={`font-bold ${log.color as string}`}>{log.speaker}</span>
                              <span className="text-xs text-zinc-500 bg-black/20 px-2 py-0.5 rounded uppercase tracking-wider">{log.role}</span>
                            </div>
                            <div className="prose prose-invert prose-sm max-w-none text-zinc-300 leading-relaxed">
                              <ReactMarkdown>{log.message}</ReactMarkdown>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                    {isDebating && (
                      <div className="flex items-center gap-3 text-zinc-500 p-4">
                        <Loader2 size={16} className="animate-spin" />
                        <span className="text-sm font-medium animate-pulse">Awaiting next speaker...</span>
                      </div>
                    )}
                    <div ref={debateEndRef} />
                  </div>
                )}
              </div>
            ) : (
              <div className="prose prose-invert prose-zinc max-w-none text-sm leading-relaxed whitespace-pre-wrap">
                {run.output_format === 'markdown' ? (
                  <ReactMarkdown>{content}</ReactMarkdown>
                ) : run.output_format === 'json' ? (
                  <pre className="text-emerald-300 font-mono bg-zinc-900 p-4 rounded-lg">{content}</pre>
                ) : run.output_format === 'csv' ? (
                  <pre className="text-zinc-300 font-mono bg-zinc-900 p-4 rounded-lg">{content}</pre>
                ) : (
                  content
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assistant Sidebar */}
      {isAssistantOpen && (
        <div className="w-1/3 max-w-md flex flex-col bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden shadow-2xl animate-in slide-in-from-right-8">
          <div className="flex items-center justify-between p-4 border-b border-zinc-800 bg-zinc-900">
            <div className="flex items-center gap-2 text-emerald-400 font-medium">
              <Edit3 size={16} />
              Iterative Assistant
            </div>
            <button onClick={() => setIsAssistantOpen(false)} className="text-zinc-500 hover:text-zinc-300">
              <X size={18} />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatHistory.length === 0 ? (
              <div className="text-center text-zinc-500 text-sm mt-8">
                <p>Hi! I can help you review or rewrite this artifact.</p>
                <p className="mt-2">Try saying: "Make the intro more professional" or "Format section 2 as a table"</p>
              </div>
            ) : (
              chatHistory.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-lg p-3 text-sm ${msg.role === 'user' ? 'bg-emerald-500/20 text-emerald-100 border border-emerald-500/30' : 'bg-zinc-800/80 text-zinc-200 border border-zinc-700/50'}`}>
                    <ReactMarkdown className="prose prose-invert prose-sm max-w-none prose-p:leading-relaxed prose-pre:bg-zinc-900/50">
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                </div>
              ))
            )}
            {isAssistantTyping && (
              <div className="flex justify-start">
                <div className="bg-zinc-800/80 border border-zinc-700/50 rounded-lg p-3 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-emerald-400" />
                  <span className="text-xs text-zinc-400">Assistant is thinking...</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="p-4 bg-zinc-900 border-t border-zinc-800">
            <div className="relative flex items-center">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Ask for edits or feedback..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-4 pr-12 py-3 text-sm text-white focus:outline-none focus:border-zinc-600"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || isAssistantTyping}
                className="absolute right-2 p-2 text-emerald-400 hover:text-emerald-300 disabled:text-zinc-600 disabled:hover:text-zinc-600 transition-colors"
              >
                <Send size={16} />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
