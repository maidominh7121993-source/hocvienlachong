import React, { useState, useEffect, useRef, useMemo } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged, 
  signInWithCustomToken 
} from 'firebase/auth';
import {
  getFirestore, doc, setDoc, collection, onSnapshot,
  query, orderBy, getDoc, limit, deleteDoc, addDoc, updateDoc, writeBatch, serverTimestamp
} from 'firebase/firestore';
import {
  MessageSquare, Send, LogOut, Settings,
  X, FileDown, DoorClosed, DoorOpen, PlayCircle, Trash2, 
  Megaphone, TrendingUp, FileSpreadsheet, Users, ShieldCheck, Globe, Layout, Volume2, Shield, MousePointer2, Ban,
  Plus, Bot, MessageCircle, Smartphone, Monitor, Info, Activity, UserMinus
} from 'lucide-react';

// ===========================================================================
// CONFIGURATION & UTILS
// ===========================================================================
const firebaseConfig = typeof __firebase_config !== 'undefined' 
  ? JSON.parse(__firebase_config) 
  : {
      apiKey: "AIzaSyDvkFaS0I9jHy1Oa-I0Kh6L6JDxI7ijKHY",
      authDomain: "livefish-prod.firebaseapp.com",
      projectId: "livefish-prod",
      storageBucket: "livefish-prod.firebasestorage.app",
      messagingSenderId: "1021892050926",
      appId: "1:1021892050926:web:cbb79ea77138760975731b"
    };

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'lac-hong-v4'; 

const ROLES = { ADMIN: 'admin', STUDENT: 'student', GUEST: 'guest' };

// Bộ lọc từ nhạy cảm - Không chặn nhầm thuật ngữ Trading/Giao tiếp
const SENSITIVE_WORDS = ["đm", "vcl", "ngu", "lừa đảo", "súc vật", "con chó"]; 

const TEXTS = {
  title: "HỌC VIỆN LẠC HỒNG",
  intro_btn: "BẮT ĐẦU TRẢI NGHIỆM",
  auth_title: "XÁC THỰC HỘI VIÊN",
  login_btn: "ĐĂNG NHẬP NGAY",
  guest_btn: "VÀO XEM TỰ DO",
  online: "ĐANG XEM",
  interaction: "TƯƠNG TÁC TRỰC TUYẾN",
  chat_placeholder: "Gửi phản hồi của bạn...",
  chat_guest_denied: "Vui lòng đăng nhập để bình luận",
  admin_panel: "TRUNG TÂM ĐIỀU HÀNH",
  attendance: "BÁO CÁO THỜI LƯỢNG HỌC",
  admin_display_name: "Admin Hệ Thống",
  student_label: "HỌC VIÊN"
};

export default function App() {
  const [user, setUser] = useState(null);
  const [step, setStep] = useState('intro');
  const [currentUserData, setCurrentUserData] = useState(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('general');
  const [messages, setMessages] = useState([]);
  const [botMessages, setBotMessages] = useState([]);
  const [newBotMsg, setNewBotMsg] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [viewersCount, setViewersCount] = useState(0);
  const [loginForm, setLoginForm] = useState({ id: '', pass: '' });
  const [chatInput, setChatInput] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [newUser, setNewUser] = useState({ id: '', pass: '', name: '', role: 'student' });
  const [showUnmute, setShowUnmute] = useState(true);
  const [lastMessageTime, setLastMessageTime] = useState(0);

  const [config, setConfig] = useState({
    liveUrl: 'https://player.kick.com/lac-hong-2026',
    isLiveOpen: true,
    disableVideoInteraction: false,
    fakeViewersBase: 12500,
    fakeViewersEnabled: true,
    marqueeMessage: "Chào mừng các bạn đến với Học viện Lạc Hồng. Chúc các bạn có những giờ học bổ ích!",
    maxViewersRecord: 0,
    totalComments: 0,
    serverStatus: 'stable'
  });

  const canvasRef = useRef(null);
  const chatEndRef = useRef(null);
  const animationFrameId = useRef(null);
  const deviceId = useMemo(() => Math.random().toString(36).substring(2, 15), []);

  // Background Canvas Animation
  useEffect(() => {
    if (['intro', 'login', 'trailer'].includes(step)) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let w, h, stars = [];
      const init = () => {
        w = canvas.width = window.innerWidth;
        h = canvas.height = window.innerHeight;
        stars = Array.from({ length: 400 }, () => ({
          x: Math.random() * w - w / 2, y: Math.random() * h - h / 2,
          z: Math.random() * w, o: Math.random() * 0.8 + 0.2
        }));
      };
      const draw = () => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        stars.forEach(s => {
          s.z -= 2; if (s.z <= 0) s.z = w;
          const x = (s.x / s.z) * w; const y = (s.y / s.z) * h;
          const size = (1 - s.z / w) * 2;
          ctx.beginPath(); ctx.fillStyle = `rgba(34, 211, 238, ${s.o})`;
          ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
        animationFrameId.current = requestAnimationFrame(draw);
      };
      window.addEventListener('resize', init);
      init(); draw();
      return () => {
        window.removeEventListener('resize', init);
        if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
      };
    }
  }, [step]);

  // Auth & Session (Multi-device management)
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token).catch(() => signInAnonymously(auth));
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  // Session Control: Forced logout if new login detected
  useEffect(() => {
    if (currentUserData && currentUserData.role !== ROLES.ADMIN && step === 'live') {
      const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'sessions', currentUserData.id);
      
      // Ghi nhận phiên làm việc hiện tại
      setDoc(sessionRef, { 
        activeId: deviceId, 
        lastSeen: Date.now(),
        platform: /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'iOS' : /Android/i.test(navigator.userAgent) ? 'Android' : 'PC'
      }, { merge: true });

      const unsubSession = onSnapshot(sessionRef, (snap) => {
        if (snap.exists() && snap.data().activeId !== deviceId) {
          alert("Tài khoản của bạn đang được sử dụng trên một thiết bị khác. Bạn sẽ bị đăng xuất.");
          setStep('login');
          setCurrentUserData(null);
        }
      });
      return () => unsubSession();
    }
  }, [currentUserData, step, deviceId]);

  // Firestore Listeners
  useEffect(() => {
    if (!user) return;
    
    const unsubConfig = onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'global'), (d) => {
      if (d.exists()) setConfig(prev => ({ ...prev, ...d.data() }));
    }, (err) => console.error(err));

    const unsubMsg = onSnapshot(query(collection(db, 'artifacts', appId, 'public', 'data', 'messages'), orderBy('timestamp', 'asc'), limit(60)), s => {
      setMessages(s.docs.map(d => ({ id: d.id, ...d.data() })));
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });

    const unsubBot = onSnapshot(collection(db, 'artifacts', appId, 'public', 'data', 'bot_messages'), s => {
      setBotMessages(s.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    const unsubUsers = onSnapshot(collection(db, 'artifacts', appId, 'public', 'data', 'users'), s => {
      setAccounts(s.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    const unsubAttendance = onSnapshot(collection(db, 'artifacts', appId, 'public', 'data', 'attendance'), s => {
      setAttendanceLogs(s.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubConfig(); unsubMsg(); unsubBot(); unsubUsers(); unsubAttendance();
    };
  }, [user]);

  const filterText = (text) => {
    let clean = text;
    SENSITIVE_WORDS.forEach(word => {
      const regex = new RegExp(word, 'gi');
      clean = clean.replace(regex, '***');
    });
    return clean;
  };

  const handleSendMessage = async (text) => {
    if (!text.trim() || !user || currentUserData?.role === ROLES.GUEST) return;
    
    // Rate Limiting: 3s/message for students
    const now = Date.now();
    if (currentUserData.role !== ROLES.ADMIN && now - lastMessageTime < 3000) {
      return alert("Vui lòng đợi 3 giây giữa mỗi lần bình luận.");
    }

    const cleanText = filterText(text);
    const msgData = {
      text: cleanText,
      senderId: currentUserData.id,
      senderName: currentUserData.displayName || currentUserData.id,
      role: currentUserData.role,
      timestamp: Date.now()
    };

    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'messages'), msgData);
      setLastMessageTime(now);
      setChatInput('');
      updateConfig({ totalComments: (config.totalComments || 0) + 1 });
    } catch (e) { console.error(e); }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    
    if (loginForm.id === 'admin' && loginForm.pass === 'admin2026') {
      setCurrentUserData({ id: 'admin', role: ROLES.ADMIN, displayName: TEXTS.admin_display_name });
      setStep('live'); setIsLoggingIn(false); return;
    }

    try {
      const userRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', loginForm.id);
      const userDoc = await getDoc(userRef);
      if (userDoc.exists() && userDoc.data().pass === loginForm.pass) {
        setCurrentUserData({ id: userDoc.id, ...userDoc.data(), role: ROLES.STUDENT });
        setStep('live');
      } else {
        alert("Thông tin đăng nhập không chính xác.");
      }
    } catch (err) {
      alert("Lỗi máy chủ, vui lòng thử lại sau.");
    } finally { setIsLoggingIn(false); }
  };

  const updateConfig = async (fields) => {
    if (!user) return;
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'global'), fields, { merge: true });
  };

  const exportToCSV = (data, filename) => {
    if (!data.length) return;
    const headers = Object.keys(data[0]).join(",");
    const rows = data.map(obj => Object.values(obj).join(",")).join("\n");
    const blob = new Blob([`${headers}\n${rows}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${filename}.csv`);
    link.click();
  };

  useEffect(() => {
    if (config.fakeViewersEnabled) {
      const interval = setInterval(() => {
        const base = parseInt(config.fakeViewersBase) || 12000;
        const current = base + Math.floor(Math.random() * 400 - 200);
        setViewersCount(current);
        if (current > (config.maxViewersRecord || 0)) {
          updateConfig({ maxViewersRecord: current });
        }
      }, 4000);
      return () => clearInterval(interval);
    } else setViewersCount(1);
  }, [config.fakeViewersEnabled, config.fakeViewersBase]);

  return (
    <div className="fixed inset-0 bg-black text-white flex flex-col overflow-hidden font-sans select-none touch-manipulation">
      {['intro', 'login', 'trailer'].includes(step) && <canvas ref={canvasRef} className="absolute inset-0 z-0 opacity-60" />}

      {step === 'intro' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 p-4">
          <div className="text-center cursor-pointer group" onClick={()=>setStep('trailer')}>
            <h1 className="text-4xl md:text-8xl font-black tracking-[10px] md:tracking-[20px] uppercase mb-10 text-cyan-400 drop-shadow-[0_0_25px_cyan] animate-pulse leading-tight">{TEXTS.title}</h1>
            <div className="inline-flex items-center gap-5 px-8 py-4 md:px-10 md:py-5 border-2 border-cyan-500/40 rounded-full group-hover:bg-cyan-500/20 transition-all bg-black/60 backdrop-blur-xl shadow-2xl">
              <PlayCircle size={24} className="text-cyan-400" />
              <span className="text-[10px] md:text-xs tracking-[4px] md:tracking-[6px] font-black text-cyan-400 uppercase">{TEXTS.intro_btn}</span>
            </div>
          </div>
        </div>
      )}

      {step === 'trailer' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black">
          <div className="flex flex-col items-center">
            <h2 className="text-2xl md:text-4xl font-black tracking-[8px] md:tracking-[12px] uppercase mb-4 text-cyan-300 text-center animate-pulse">LẠC HỒNG ACADEMY</h2>
            <div className="w-32 h-1 bg-cyan-500/50 rounded-full overflow-hidden mb-6">
                <div className="h-full bg-cyan-400 animate-[loading_2s_ease-in-out_infinite]" style={{width: '60%'}}></div>
            </div>
            <p className="text-[9px] tracking-[4px] text-cyan-500 font-bold uppercase">Hệ thống đang sẵn sàng...</p>
          </div>
          {setTimeout(() => setStep('login'), 2200) && null}
        </div>
      )}

      {step === 'login' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
          <div className="w-full max-w-md p-6 md:p-10 border border-white/10 rounded-[2.5rem] bg-black/80 backdrop-blur-3xl shadow-2xl">
            <div className="flex justify-center mb-6"><ShieldCheck size={40} className="text-cyan-400" /></div>
            <h2 className="text-[10px] md:text-[12px] font-black tracking-[6px] text-center mb-8 text-cyan-400 uppercase">{TEXTS.auth_title}</h2>
            <form onSubmit={handleLogin} className="space-y-4">
               <div className="relative">
                 <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 text-cyan-500/50" size={16} />
                 <input value={loginForm.id} onChange={e=>setLoginForm(p=>({...p, id:e.target.value}))} className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 pl-12 text-sm outline-none focus:border-cyan-500 font-bold uppercase transition-all" placeholder="Tên đăng nhập" />
               </div>
               <div className="relative">
                 <ShieldCheck className="absolute left-4 top-1/2 -translate-y-1/2 text-cyan-500/50" size={16} />
                 <input type="password" value={loginForm.pass} onChange={e=>setLoginForm(p=>({...p, pass:e.target.value}))} className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 pl-12 text-sm outline-none focus:border-cyan-500 font-bold transition-all" placeholder="••••••••" />
               </div>
               <button type="submit" className="w-full bg-cyan-600 py-4 rounded-2xl font-black text-[10px] tracking-[4px] uppercase hover:bg-cyan-500 transition-all shadow-lg active:scale-95 disabled:opacity-50" disabled={isLoggingIn}>{isLoggingIn ? "Đang xác thực..." : TEXTS.login_btn}</button>
            </form>
            <button onClick={()=>{ setCurrentUserData({id:`GUEST_${Math.floor(Math.random()*9999)}`, role: ROLES.GUEST, displayName: 'Khách tự do'}); setStep('live'); }} className="w-full mt-6 py-3 text-[10px] font-black tracking-[3px] uppercase text-slate-500 hover:text-cyan-400 transition-colors">{TEXTS.guest_btn}</button>
          </div>
        </div>
      )}

      {step === 'live' && currentUserData && (
        <div className="flex flex-col h-full bg-[#050505]">
            <header className="h-14 md:h-16 border-b border-white/10 flex items-center justify-between px-4 md:px-6 z-50 bg-[#080808]">
              <div className="flex items-center gap-3 overflow-hidden">
                  <h1 className="font-black tracking-[2px] md:tracking-[4px] text-[10px] md:text-[12px] uppercase text-cyan-400 truncate">{TEXTS.title}</h1>
                  <div className="flex items-center gap-2 text-[9px] font-black text-slate-400 bg-white/5 px-2.5 py-1.5 rounded-full border border-white/5 shrink-0">
                     <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shadow-[0_0_10px_green]" />
                     {viewersCount.toLocaleString()}
                  </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                  {currentUserData.role === ROLES.ADMIN && <button onClick={()=>setAdminOpen(true)} className="p-2 bg-cyan-600/10 text-cyan-400 rounded-xl border border-cyan-500/20 active:bg-cyan-600/30 transition-all"><Settings size={16}/></button>}
                  <button onClick={() => { setStep('login'); setCurrentUserData(null); }} className="p-2 bg-red-600/10 text-red-500 rounded-xl border border-red-500/20 active:bg-red-600/30 transition-all"><LogOut size={16}/></button>
              </div>
            </header>

            <div className="h-8 md:h-9 bg-cyan-950/20 border-b border-white/5 flex items-center overflow-hidden relative z-40">
              <div className="absolute left-0 top-0 bottom-0 bg-[#080808] px-3 flex items-center z-10 border-r border-white/10 shadow-xl"><Megaphone size={14} className="text-cyan-400" /></div>
              <div className="whitespace-nowrap flex animate-marquee pl-[100%] py-1 text-[10px] font-bold text-cyan-300/80 uppercase tracking-[2px]">{config.marqueeMessage}</div>
            </div>

            <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
              <main className="w-full md:flex-1 aspect-video md:aspect-auto bg-black relative flex flex-col overflow-hidden">
                  <iframe 
                    src={config.liveUrl.includes('kick.com') ? `https://player.kick.com/${config.liveUrl.split('/').filter(Boolean).pop()}?muted=${showUnmute}&autoplay=true&chat=false` : config.liveUrl} 
                    className="w-full h-full border-none pointer-events-auto" 
                    allowFullScreen 
                  />
                  
                  {config.disableVideoInteraction && currentUserData.role !== ROLES.ADMIN && (
                    <div className="absolute inset-0 z-10 pointer-events-auto cursor-not-allowed">
                        <div className="absolute top-4 right-4 bg-black/80 px-4 py-2 rounded-full border border-white/10 flex items-center gap-2 text-[10px] font-bold text-cyan-400 backdrop-blur-md">
                           <Ban size={12} /> TƯƠNG TÁC BỊ CHẶN
                        </div>
                    </div>
                  )}

                  {showUnmute && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm pointer-events-auto p-4 text-center">
                      <button onClick={()=>setShowUnmute(false)} className="flex flex-col items-center gap-4 bg-cyan-600 hover:bg-cyan-500 px-10 py-8 rounded-[2.5rem] shadow-2xl animate-bounce max-w-[300px] border border-cyan-400/20">
                        <Volume2 size={40} className="text-white" />
                        <span className="font-black text-[10px] md:text-xs uppercase tracking-[4px]">Bấm để nghe âm thanh</span>
                      </button>
                    </div>
                  )}
              </main>

              <aside className="w-full md:w-[360px] flex-1 md:flex-none border-t md:border-t-0 md:border-l border-white/10 bg-[#080808] flex flex-col overflow-hidden">
                  <div className="h-10 md:h-12 border-b border-white/10 flex items-center justify-between px-5">
                    <div className="text-[9px] md:text-[10px] font-black uppercase text-cyan-400 flex items-center"><MessageSquare size={14} className="mr-2"/> {TEXTS.interaction}</div>
                    <div className="text-[8px] font-bold text-slate-500 flex items-center gap-1"><Activity size={10} className="text-green-500"/> Realtime</div>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-black/20">
                    {messages.map((m) => (
                       <div key={m.id} className={`group flex flex-col gap-1 ${m.senderId === currentUserData.id ? 'items-end' : ''}`}>
                          <div className="flex items-center gap-2">
                             {currentUserData.role === ROLES.ADMIN && <button onClick={async()=>await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'messages', m.id))} className="text-red-500 hover:scale-110 transition-transform p-1 opacity-0 group-hover:opacity-100"><Trash2 size={12} /></button>}
                             <span className={`text-[8px] md:text-[9px] font-black uppercase ${m.role === ROLES.ADMIN ? 'text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20' : 'text-cyan-400'}`}>{m.senderName}</span>
                          </div>
                          <div className={`p-3 rounded-2xl text-[12px] border transition-all ${m.senderId === currentUserData.id ? 'bg-cyan-600/10 border-cyan-500/30 text-cyan-50 rounded-tr-none' : 'bg-white/5 border-white/10 text-slate-200 rounded-tl-none'}`}>
                            {m.text}
                          </div>
                       </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>

                  <div className="p-3 md:p-4 border-t border-white/10 bg-[#050505]">
                    {currentUserData.role === ROLES.GUEST ? (
                        <div className="w-full py-3 bg-white/5 border border-white/5 rounded-2xl text-center text-[10px] font-bold text-slate-500 uppercase tracking-widest">{TEXTS.chat_guest_denied}</div>
                    ) : (
                        <form onSubmit={e=>{ e.preventDefault(); handleSendMessage(chatInput); }} className="flex gap-2">
                           <input 
                             value={chatInput} 
                             onChange={e=>setChatInput(e.target.value)} 
                             placeholder={TEXTS.chat_placeholder} 
                             className="flex-1 bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-xs outline-none focus:border-cyan-500 placeholder:opacity-30 transition-all" 
                           />
                           <button type="submit" className="px-5 bg-cyan-600 rounded-2xl hover:bg-cyan-500 active:scale-90 transition-all shadow-lg flex items-center justify-center"><Send size={18}/></button>
                        </form>
                    )}
                  </div>
              </aside>
            </div>
        </div>
      )}

      {adminOpen && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-xl flex items-center justify-center p-2 md:p-4 overflow-hidden">
           <div className="w-full max-w-6xl bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] md:rounded-[3.5rem] h-[95vh] flex flex-col overflow-hidden shadow-2xl relative">
              <header className="p-4 md:p-6 border-b border-white/10 flex flex-col md:flex-row items-center justify-between bg-white/5 gap-4">
                 <div className="flex items-center gap-4 shrink-0">
                    <div className="w-10 h-10 bg-cyan-500/10 rounded-xl flex items-center justify-center border border-cyan-500/30">
                        <Shield className="text-cyan-400" size={20} />
                    </div>
                    <div>
                        <h2 className="font-black text-[10px] md:text-xs tracking-[2px] uppercase">{TEXTS.admin_panel}</h2>
                        <p className="text-[8px] font-bold text-slate-500 uppercase">Hệ thống Lạc Hồng V4</p>
                    </div>
                 </div>
                 <div className="flex flex-wrap justify-center gap-1 md:gap-2">
                    {[
                      {id: 'general', label: 'Cấu hình', icon: Layout}, 
                      {id: 'bot', label: 'Mẫu Chat', icon: Bot},
                      {id: 'users', label: 'Hội viên', icon: Users}, 
                      {id: 'analytics', label: 'Dữ liệu', icon: TrendingUp}
                    ].map(tab => (
                      <button key={tab.id} onClick={()=>setActiveTab(tab.id)} className={`px-3 md:px-5 py-2.5 rounded-2xl text-[8px] md:text-[10px] font-black uppercase transition-all flex items-center gap-1 md:gap-2 ${activeTab===tab.id ? 'bg-cyan-600 text-white shadow-[0_0_20px_rgba(8,145,178,0.4)]' : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'}`}>
                         <tab.icon size={12}/> {tab.label}
                      </button>
                    ))}
                    <div className="w-px h-8 bg-white/10 mx-2"></div>
                    <button onClick={()=>setAdminOpen(false)} className="p-2.5 hover:bg-red-500/20 text-slate-400 rounded-xl transition-all"><X size={22}/></button>
                 </div>
              </header>
              
              <div className="flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar bg-black/40">
                  {activeTab === 'general' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-8 max-w-5xl mx-auto">
                       <div className="bg-white/5 p-6 md:p-8 rounded-[2rem] border border-white/10 space-y-6">
                         <h3 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2"><Globe size={14}/> Livestream & Thông báo</h3>
                         <div className="space-y-2">
                            <label className="text-[9px] text-slate-500 font-bold uppercase">Stream URL (Kick.com / HLS)</label>
                            <input value={config.liveUrl} onChange={e=>updateConfig({liveUrl: e.target.value})} className="w-full bg-black/60 border border-white/10 rounded-2xl p-4 text-xs focus:border-cyan-500 outline-none font-medium" />
                         </div>
                         <div className="space-y-2">
                            <label className="text-[9px] text-slate-500 font-bold uppercase">Nội dung chạy chữ</label>
                            <textarea value={config.marqueeMessage} onChange={e=>updateConfig({marqueeMessage: e.target.value})} className="w-full bg-black/60 border border-white/10 rounded-2xl p-4 text-xs focus:border-cyan-500 outline-none min-h-[100px] resize-none" />
                         </div>
                         <div className="grid grid-cols-2 gap-4">
                            <button onClick={()=>updateConfig({isLiveOpen: !config.isLiveOpen})} className={`p-4 rounded-[1.5rem] border transition-all flex flex-col items-center gap-2 ${config.isLiveOpen ? 'border-green-500/30 text-green-500 bg-green-500/5' : 'border-red-500/30 text-red-500 bg-red-500/10'}`}>{config.isLiveOpen ? <DoorOpen/> : <DoorClosed/>}<span className="text-[9px] font-black uppercase">TRẠNG THÁI: {config.isLiveOpen ? "MỞ" : "ĐÓNG"}</span></button>
                            <button onClick={()=>updateConfig({disableVideoInteraction: !config.disableVideoInteraction})} className={`p-4 rounded-[1.5rem] border transition-all flex flex-col items-center gap-2 ${config.disableVideoInteraction ? 'border-yellow-500/30 text-yellow-500 bg-yellow-500/10' : 'border-cyan-500/30 text-cyan-500 bg-cyan-500/5'}`}>{config.disableVideoInteraction ? <Ban/> : <MousePointer2/>}<span className="text-[9px] font-black uppercase">{config.disableVideoInteraction ? "ĐANG CHẶN CHUỘT" : "CHO PHÉP CHUỘT"}</span></button>
                         </div>
                       </div>
                       
                       <div className="bg-white/5 p-6 md:p-8 rounded-[2rem] border border-white/10 space-y-6">
                         <h3 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2"><TrendingUp size={14}/> Thiết lập người xem</h3>
                         <div className="flex justify-between items-center bg-black/40 p-5 rounded-[1.5rem] border border-white/5">
                            <div><p className="text-[9px] text-slate-500 font-bold uppercase">Chế độ Mắt ảo</p><h4 className="text-2xl font-black text-white">{viewersCount.toLocaleString()}</h4></div>
                            <button onClick={()=>updateConfig({fakeViewersEnabled: !config.fakeViewersEnabled})} className={`w-14 h-7 rounded-full relative transition-all ${config.fakeViewersEnabled ? 'bg-cyan-600 shadow-[0_0_15px_rgba(8,145,178,0.5)]' : 'bg-slate-700'}`}><div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${config.fakeViewersEnabled ? 'left-8' : 'left-1'}`} /></button>
                         </div>
                         <div className="space-y-4">
                            <div className="flex justify-between text-[9px] font-black uppercase"><span className="text-slate-500">Số mắt hiển thị tối thiểu</span><span className="text-cyan-400 font-black">{config.fakeViewersBase?.toLocaleString()}</span></div>
                            <input type="range" min="1000" max="100000" step="500" value={config.fakeViewersBase || 10000} onChange={e=>updateConfig({fakeViewersBase: parseInt(e.target.value)})} className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
                            <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl">
                                <p className="text-[9px] text-yellow-500 font-bold leading-relaxed uppercase flex gap-2"><Info size={12}/> Hệ thống sẽ tự động tạo dao động ngẫu nhiên xung quanh mức cơ sở để tạo cảm giác thực tế cho khán giả.</p>
                            </div>
                         </div>
                       </div>
                    </div>
                  )}

                  {activeTab === 'analytics' && (
                    <div className="space-y-6 max-w-5xl mx-auto">
                       <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="bg-gradient-to-br from-white/5 to-transparent p-8 rounded-[2rem] border border-white/10 text-center relative overflow-hidden group">
                             <div className="absolute -right-4 -top-4 text-cyan-500/10 group-hover:scale-110 transition-transform"><MessageCircle size={100}/></div>
                             <p className="text-[10px] font-black uppercase text-slate-500 mb-2">Tổng bình luận</p>
                             <h4 className="text-4xl font-black text-white tabular-nums">{config.totalComments || 0}</h4>
                          </div>
                          <div className="bg-gradient-to-br from-white/5 to-transparent p-8 rounded-[2rem] border border-white/10 text-center relative overflow-hidden group">
                             <div className="absolute -right-4 -top-4 text-green-500/10 group-hover:scale-110 transition-transform"><TrendingUp size={100}/></div>
                             <p className="text-[10px] font-black uppercase text-slate-500 mb-2">Người xem cao nhất</p>
                             <h4 className="text-4xl font-black text-white tabular-nums">{config.maxViewersRecord?.toLocaleString() || 0}</h4>
                          </div>
                          <div className="bg-gradient-to-br from-white/5 to-transparent p-8 rounded-[2rem] border border-white/10 text-center relative overflow-hidden group">
                             <div className="absolute -right-4 -top-4 text-yellow-500/10 group-hover:scale-110 transition-transform"><Users size={100}/></div>
                             <p className="text-[10px] font-black uppercase text-slate-500 mb-2">Hội viên hệ thống</p>
                             <h4 className="text-4xl font-black text-white tabular-nums">{accounts.length}</h4>
                          </div>
                       </div>

                       <div className="bg-white/5 p-6 md:p-8 rounded-[2rem] border border-white/10">
                          <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
                             <h3 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2"><FileSpreadsheet size={16}/> Nhật ký học tập của học viên</h3>
                             <button onClick={()=>exportToCSV(attendanceLogs, 'bao-cao-hoc-tap-lac-hong')} className="px-4 py-2 bg-green-600/20 text-green-400 border border-green-500/20 rounded-xl text-[10px] font-black uppercase flex items-center gap-2 hover:bg-green-600 hover:text-white transition-all"><FileDown size={14}/> Xuất dữ liệu .CSV</button>
                          </div>
                          <div className="overflow-x-auto rounded-xl border border-white/5">
                             <table className="w-full text-left text-[11px] min-w-[600px]"><thead className="bg-white/5 uppercase text-slate-500"><tr className="border-b border-white/10"><th className="p-4">Tên Học Viên</th><th className="p-4">ID Đăng Nhập</th><th className="p-4">Ngày Tham Gia</th><th className="p-4">Tổng Thời Lượng</th></tr></thead>
                             <tbody>{attendanceLogs.sort((a,b)=>b.lastSeen - a.lastSeen).map(log => (
                               <tr key={log.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                                 <td className="p-4 font-bold text-cyan-400 uppercase">{log.userName}</td><td className="p-4 font-mono opacity-50">{log.userId}</td><td className="p-4">{log.date}</td><td className="p-4 font-black text-white">{Math.round(log.duration / 60)} PHÚT</td>
                               </tr>
                             ))}</tbody></table>
                          </div>
                       </div>
                    </div>
                  )}

                  {activeTab === 'bot' && (
                    <div className="max-w-2xl mx-auto space-y-6">
                       <div className="bg-white/5 p-8 rounded-[2.5rem] border border-white/10 space-y-6">
                          <div>
                            <h3 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2"><Bot size={16}/> Quản lý tin nhắn mẫu (Bot Chat)</h3>
                            <p className="text-[9px] text-slate-500 font-bold mt-1 uppercase">Sử dụng để gửi nhanh các thông báo hoặc kích hoạt tương tác giả.</p>
                          </div>
                          <div className="flex gap-2">
                             <input value={newBotMsg} onChange={e=>setNewBotMsg(e.target.value)} placeholder="Nội dung tin nhắn cần gửi nhanh..." className="flex-1 bg-black/60 border border-white/10 rounded-2xl px-5 py-4 text-xs outline-none focus:border-cyan-500 font-medium" />
                             <button onClick={async() => { if(!newBotMsg) return; await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'bot_messages'), { text: newBotMsg }); setNewBotMsg(''); }} className="px-6 bg-cyan-600 rounded-2xl hover:bg-cyan-500 transition-all shadow-lg active:scale-95"><Plus size={24}/></button>
                          </div>
                          <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                             {botMessages.map(bm => (
                               <div key={bm.id} className="bg-black/40 p-4 rounded-2xl border border-white/5 flex justify-between items-center group hover:border-cyan-500/30 transition-all">
                                  <div className="flex items-center gap-3">
                                      <div className="w-2 h-2 bg-cyan-500 rounded-full"></div>
                                      <span className="text-xs text-slate-300 font-bold uppercase tracking-wider">{bm.text}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                      <button onClick={()=>handleSendMessage(bm.text)} className="p-2 bg-cyan-600/20 text-cyan-400 rounded-lg hover:bg-cyan-600 hover:text-white transition-all"><Send size={14}/></button>
                                      <button onClick={()=>deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'bot_messages', bm.id))} className="p-2 bg-red-500/20 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all"><Trash2 size={14}/></button>
                                  </div>
                               </div>
                             ))}
                          </div>
                       </div>
                    </div>
                  )}

                  {activeTab === 'users' && (
                    <div className="space-y-6 max-w-5xl mx-auto">
                       <div className="bg-white/5 p-6 rounded-[2rem] border border-white/10">
                          <h3 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest mb-4">Thêm tài khoản hội viên mới</h3>
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                             <input value={newUser.id} onChange={e=>setNewUser(p=>({...p, id:e.target.value}))} placeholder="USERNAME" className="bg-black/60 border border-white/10 rounded-2xl px-4 py-3 text-xs font-bold outline-none focus:border-cyan-500 uppercase" />
                             <input value={newUser.pass} onChange={e=>setNewUser(p=>({...p, pass:e.target.value}))} placeholder="PASSWORD" className="bg-black/60 border border-white/10 rounded-2xl px-4 py-3 text-xs font-bold outline-none focus:border-cyan-500" />
                             <input value={newUser.name} onChange={e=>setNewUser(p=>({...p, name:e.target.value}))} placeholder="HỌ TÊN" className="bg-black/60 border border-white/10 rounded-2xl px-4 py-3 text-xs font-bold outline-none focus:border-cyan-500" />
                             <button onClick={async()=>{
                               if(!newUser.id || !newUser.pass) return alert("Vui lòng điền đủ Username/Pass");
                               await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', newUser.id), { ...newUser, displayName: newUser.name || newUser.id, createdAt: Date.now() });
                               setNewUser({id:'',pass:'',name:'',role:'student'});
                             }} className="bg-cyan-600 rounded-2xl text-[10px] font-black uppercase hover:bg-cyan-500 py-3 shadow-lg transition-all">TẠO TÀI KHOẢN</button>
                          </div>
                       </div>
                       
                       <div className="bg-white/5 rounded-[2rem] border border-white/10 overflow-hidden">
                          <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/5">
                             <span className="text-[10px] font-black text-slate-500 uppercase">Danh sách hội viên ({accounts.length})</span>
                             <button onClick={()=>exportToCSV(accounts, 'danh-sach-hoi-vien')} className="text-[9px] font-black text-cyan-400 uppercase hover:underline">Xuất hội viên .CSV</button>
                          </div>
                          <div className="overflow-x-auto">
                             <table className="w-full text-left text-[11px] min-w-[500px]"><thead className="bg-black/40 uppercase text-slate-500"><tr className="border-b border-white/10"><th className="p-4">Tài khoản</th><th className="p-4">Mật khẩu</th><th className="p-4">Tên hiển thị</th><th className="p-4">Thao tác</th></tr></thead>
                             <tbody>{accounts.map(acc => (
                               <tr key={acc.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                                 <td className="p-4 font-bold uppercase text-white">{acc.id}</td><td className="p-4 font-mono opacity-50">{acc.pass || acc.password}</td><td className="p-4 text-cyan-400 font-bold">{acc.displayName}</td>
                                 <td className="p-4 flex gap-2">
                                    <button onClick={async() => {
                                        const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'sessions', acc.id);
                                        await setDoc(sessionRef, { activeId: 'KICKED_BY_ADMIN' }, { merge: true });
                                        alert("Đã yêu cầu đăng xuất cho tài khoản: " + acc.id);
                                    }} className="p-2 bg-yellow-500/10 text-yellow-500 rounded-lg hover:bg-yellow-500 hover:text-white transition-all" title="Đá tài khoản"><UserMinus size={14}/></button>
                                    <button onClick={async()=> { if(confirm("Xóa tài khoản này?")) await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', acc.id)); }} className="p-2 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all"><Trash2 size={14}/></button>
                                 </td>
                               </tr>
                             ))}</tbody></table>
                          </div>
                       </div>
                    </div>
                  )}
              </div>
           </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes marquee { 0% { transform: translateX(0); } 100% { transform: translateX(-100%); } }
        .animate-marquee { animation: marquee 40s linear infinite; }
        @keyframes loading { 0% { transform: translateX(-100%); } 100% { transform: translateX(200%); } }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(34, 211, 238, 0.2); border-radius: 10px; }
        input[type=range]::-webkit-slider-thumb { border-radius: 50%; width: 18px; height: 18px; cursor: pointer; border: 2px solid #0891b2; background: white; -webkit-appearance: none; }
        * { -webkit-tap-highlight-color: transparent; outline: none; }
        input, button, textarea { font-family: inherit; }
      `}} />
    </div>
  );
}