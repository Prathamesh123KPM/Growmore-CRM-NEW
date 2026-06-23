import { useState } from "react";
import { MessageCircle, Send, PlusCircle, CheckCheck, RefreshCw, Smartphone, Phone, Sparkles } from "lucide-react";

export default function WhatsAppPage() {
  const [activeChatId, setActiveChatId] = useState(1);
  const [chats, setChats] = useState([
    { id: 1, name: "Rohan Singhania", phone: "+91 98765 43210", lastMsg: "Please send the AV Smart City brochure.", time: "10:30 AM", unread: 2, messages: [
      { sender: "client", text: "Hello, I am interested in AV Smart City 2BHK flat.", time: "10:25 AM" },
      { sender: "client", text: "Please send the AV Smart City brochure.", time: "10:30 AM" }
    ]},
    { id: 2, name: "Meera Nair", phone: "+91 91234 56789", lastMsg: "Site visit scheduled for Sunday.", time: "09:15 AM", unread: 0, messages: [
      { sender: "agent", text: "Hi Meera, would you like to schedule a visit?", time: "09:00 AM" },
      { sender: "client", text: "Yes, site visit scheduled for Sunday.", time: "09:15 AM" }
    ]},
    { id: 3, name: "Pooja Hegde", phone: "+91 98223 34455", lastMsg: "Okay, thank you. I will discuss with my family.", time: "Yesterday", unread: 0, messages: [
      { sender: "client", text: "What is the final price for Thakur Galaxy 1BHK?", time: "Yesterday 04:30 PM" },
      { sender: "agent", text: "It is ₹24 Lakhs inclusive of stamp duty.", time: "Yesterday 04:35 PM" },
      { sender: "client", text: "Okay, thank you. I will discuss with my family.", time: "Yesterday 04:40 PM" }
    ]}
  ]);

  const [inputText, setInputText] = useState("");
  const [quickReplies, setQuickReplies] = useState([
    { title: "Intro Template", text: "Hi [Name], thank you for contacting Growmore India Housing. Here is our project catalogue: growmoreindia.com/catalogue" },
    { title: "Site Visit Invite", text: "Hi [Name], we would love to host you for a site visit at [Project] this weekend. We provide complimentary pickup and drop services. Please let us know your preferred slot." },
    { title: "Price List Shared", text: "Hi [Name], here is the detailed payment schedule and pricing breakdown for [Project] as requested. Let me know if you would like to initiate a call to discuss discounts." }
  ]);

  const activeChat = chats.find(c => c.id === activeChatId) || chats[0];

  const handleSendMessage = (textToSend = inputText) => {
    if (!textToSend.trim()) return;

    // Add to chat messages
    const updatedChats = chats.map(c => {
      if (c.id === activeChatId) {
        return {
          ...c,
          lastMsg: textToSend,
          messages: [...c.messages, { sender: "agent", text: textToSend, time: "Just Now" }]
        };
      }
      return c;
    });

    setChats(updatedChats);
    setInputText("");

    // Simulate auto reply after 2 seconds
    setTimeout(() => {
      const repliedChats = updatedChats.map(c => {
        if (c.id === activeChatId) {
          return {
            ...c,
            lastMsg: "Thank you. Our executive will call you shortly.",
            messages: [...c.messages, { sender: "client", text: "Thank you. Our executive will call you shortly.", time: "Just Now" }]
          };
        }
        return c;
      });
      setChats(repliedChats);
    }, 2000);
  };

  const handleQuickReplyClick = (replyText: string) => {
    // Replace placeholders
    const formatted = replyText
      .replace("[Name]", activeChat.name)
      .replace("[Project]", "Rajlaxxmi Park");
    handleSendMessage(formatted);
  };

  return (
    <div className="min-h-screen bg-slate-50/50 pt-20 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 h-[75vh]">
        
        {/* Chat List Pane */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm flex flex-col overflow-hidden h-full">
          <div className="p-5 border-b border-slate-50 bg-slate-50/40 flex justify-between items-center">
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm">WhatsApp Chats</h3>
              <p className="text-[10px] text-slate-400">Incoming API Messages</p>
            </div>
            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-full text-[9px] font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Linked
            </span>
          </div>

          <div className="flex-grow overflow-y-auto divide-y divide-slate-50">
            {chats.map(chat => (
              <button
                key={chat.id}
                onClick={() => {
                  setActiveChatId(chat.id);
                  // Clear unread
                  setChats(chats.map(c => c.id === chat.id ? { ...c, unread: 0 } : c));
                }}
                className={`w-full p-4 text-left hover:bg-slate-50/80 transition-colors flex justify-between items-start ${
                  activeChatId === chat.id ? "bg-indigo-50/40 border-r-2 border-indigo-600" : ""
                }`}
              >
                <div className="flex gap-3">
                  <div className="w-9 h-9 bg-slate-150 text-slate-700 rounded-xl flex items-center justify-center font-extrabold text-xs">
                    {chat.name.split(" ").map(w => w[0]).join("")}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800 text-xs">{chat.name}</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate w-40">{chat.lastMsg}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 text-[9px]">
                  <span className="text-slate-400">{chat.time}</span>
                  {chat.unread > 0 && (
                    <span className="w-4 h-4 bg-indigo-650 text-white rounded-full flex items-center justify-center font-bold text-[8px]">
                      {chat.unread}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Chat Window Pane */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-100 shadow-sm flex flex-col overflow-hidden h-full">
          
          {/* Active Chat Header */}
          <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/30">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-indigo-55 text-indigo-750 font-black rounded-xl flex items-center justify-center text-xs border border-indigo-100">
                {activeChat.name.split(" ").map(w => w[0]).join("")}
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800 text-xs">{activeChat.name}</h4>
                <p className="text-[9px] text-slate-400">{activeChat.phone} | Active Conversation</p>
              </div>
            </div>
            <a href={`tel:${activeChat.phone}`} className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600">
              <Phone className="w-4 h-4" />
            </a>
          </div>

          {/* Messages Feed */}
          <div className="flex-grow overflow-y-auto p-6 space-y-4 bg-slate-50/30">
            {activeChat.messages.map((msg, index) => {
              const isAgent = msg.sender === "agent";
              return (
                <div
                  key={index}
                  className={`flex ${isAgent ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[70%] p-3.5 rounded-2xl text-xs space-y-1 ${
                    isAgent 
                      ? "bg-slate-900 text-white rounded-tr-xs" 
                      : "bg-white text-slate-700 border border-slate-100 rounded-tl-xs shadow-xs"
                  }`}>
                    <p className="leading-relaxed">{msg.text}</p>
                    <div className="flex justify-end items-center gap-1 text-[8px] opacity-60">
                      <span>{msg.time}</span>
                      {isAgent && <CheckCheck className="w-3 h-3 text-indigo-400" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Replies Tray */}
          <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/20 flex gap-2 overflow-x-auto">
            {quickReplies.map((qr, idx) => (
              <button
                key={idx}
                onClick={() => handleQuickReplyClick(qr.text)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-600 hover:text-indigo-650 hover:border-indigo-200 transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-3 h-3 text-indigo-500" />
                {qr.title}
              </button>
            ))}
          </div>

          {/* Input field */}
          <div className="p-4 border-t border-slate-100 flex gap-3 bg-white">
            <input
              type="text"
              placeholder="Type your message..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
              className="flex-grow px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs outline-none focus:border-indigo-650 focus:bg-white text-slate-700"
            />
            <button
              onClick={() => handleSendMessage()}
              className="px-4 py-2.5 bg-indigo-650 hover:bg-indigo-700 text-white rounded-2xl flex items-center justify-center cursor-pointer shadow-md shadow-indigo-100"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>

        </div>

      </div>
    </div>
  );
}
