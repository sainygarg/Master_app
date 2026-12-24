import { ExternalLink, Trash2, Play, X, Calendar, Clock, ClipboardList, Save, Database, CheckCircle2, Plus, Loader2, Square, FileCheck } from 'lucide-react';
import AudioPlayer from '../../components/AudioPlayer';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../components/layout/AdminLayout';
import { useDispatch, useSelector } from 'react-redux';
import { assignTaskInTable, uniqueDepartmentData, uniqueDoerNameData, uniqueGivenByData } from '../../redux/slice/assignTaskSlice';
import { customDropdownDetails } from '../../redux/slice/settingSlice';
import supabase from "../../SupabaseClient";
import { sendTaskAssignmentNotification, isWhatsAppConnected } from '../../services/whatsappService';
import { useMagicToast } from '../../context/MagicToastContext';
import { ReactMediaRecorder } from 'react-media-recorder';
import CalendarComponent from '../../components/CalendarComponent'

import { Mic } from 'lucide-react';

const formatDate = (date) => date ? date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";
const formatDateISO = (date) => {
    if (!date) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const FREQUENCY_OPTIONS = [
    "One Time (No Recurrence)", "Alternate Day", "Daily", "Weekly",
    "Fortnight", "Monthly", "Quarterly", "Half Yearly", "Yearly"
];

const defaultTask = (frequency = "One Time (No Recurrence)") => ({
    id: Date.now() + Math.random(),
    department: "",
    givenBy: "",
    doer: "",
    description: "",
    frequency,
    duration: "",
    enableReminders: true,
    requireAttachment: false,
    date: null,
    time: "09:00",
    recordedAudio: null,
    showCalendar: false,
    references: [],
});

// --- AUDIO UTILITIES ---
const _isAudioUrl = (url) => {
    if (!url || typeof url !== 'string') return false;
    return url.startsWith('http') && (
        url.includes('audio-recordings') ||
        url.includes('voice-notes') ||
        url.match(/\.(mp3|wav|ogg|webm|m4a|aac)(\?.*)?$/i)
    );
};

const getYouTubeId = (url) => {
    if (!url || typeof url !== 'string') return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
};


// Single Task Card
function TaskCard({ task, index, total, department, doerName, givenBy, frequencyOptions = FREQUENCY_OPTIONS, _dispatch, onUpdate, onRemove }) {
    const handleChange = (e) => {
        onUpdate(task.id, { [e.target.name]: e.target.value });
    };

    // Filter doers based on task date and leave status
    const getFilteredDoers = () => {
        if (!doerName || !Array.isArray(doerName)) return [];

        const taskD = task.date ? new Date(task.date) : new Date();
        taskD.setHours(0, 0, 0, 0);

        return doerName.filter(user => {
            if (typeof user === 'string') return true;

            if (user.status === 'inactive') return false;

            // Leave filter
            if ((user.status === 'on leave' || user.status === 'on_leave') && user.leave_date && user.leave_end_date) {
                const leaveS = new Date(user.leave_date);
                const leaveE = new Date(user.leave_end_date);
                leaveS.setHours(0, 0, 0, 0);
                leaveE.setHours(0, 0, 0, 0);

                if (taskD >= leaveS && taskD <= leaveE) {
                    return false;
                }
            }

            // HOD Restriction & Reporting Group Filter
            const currentU = (localStorage.getItem("user-name") || "").toLowerCase().trim();
            const currentR = (localStorage.getItem("role") || "").toLowerCase().trim();

            if (currentR === "hod") {
                const dName = (user.user_name || user.name || "").toLowerCase().trim();
                const reportedBy = (user.reported_by || "").toLowerCase().trim();

                // Only show themselves OR their direct reports
                if (dName !== currentU && reportedBy !== currentU) return false;

                // If it's themselves, check for explicit self-assign rights
                if (dName === currentU && !user.can_self_assign) return false;
            }

            if (currentR === "user") {
                const dName = (user.user_name || user.name || "").toLowerCase().trim();
                // ONLY show themselves, and only if they have self-assign rights
                if (dName !== currentU) return false;
                if (!user.can_self_assign) return false;
            }

            return true;
        });
    };

    return (
        <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-visible hover:shadow-md transition-all duration-300">
            {/* Card Header */}
            <div className="flex items-center justify-between px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#FAF6F0] border-b border-[#E8DFD3] rounded-t-2xl">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-[#5B172E] text-white flex items-center justify-center text-xs font-bold shadow-xs shrink-0">
                        {index + 1}
                    </div>
                    <span className="text-sm font-bold text-[#431021]">Task {index + 1}</span>
                    {task.doer && <span className="text-xs text-[#9B783E] font-semibold truncate">— {task.doer}</span>}
                </div>
                {total > 1 && (
                    <button type="button" onClick={() => onRemove(task.id)} className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-all cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                    </button>
                )}
            </div>

            <div className="p-3.5 sm:p-5 space-y-4">
                {/* Department & Assign From */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">
                            Department <span className="text-red-500">*</span>
                        </label>
                        <select
                            name="department"
                            value={task.department}
                            onChange={(e) => {
                                onUpdate(task.id, { department: e.target.value });
                            }}
                            className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white transition-all text-sm"
                        >
                            <option value="">Select Department</option>
                            {department.map((d, i) => (
                                <option key={i} value={typeof d === 'string' ? d : d.department}>
                                    {typeof d === 'string' ? d : d.department}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">
                            Assign From <span className="text-red-500">*</span>
                        </label>
                        <select
                            name="givenBy"
                            value={task.givenBy}
                            onChange={handleChange}
                            disabled={(localStorage.getItem("role")?.toUpperCase() === "HOD" || (localStorage.getItem("role")?.toLowerCase() === "admin" && localStorage.getItem("user-name")?.toLowerCase() !== "admin"))}
                            className={`w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white transition-all text-sm ${(localStorage.getItem("role")?.toUpperCase() === "HOD" || (localStorage.getItem("role")?.toLowerCase() === "admin" && localStorage.getItem("user-name")?.toLowerCase() !== "admin")) ? 'opacity-70 cursor-not-allowed' : ''}`}
                        >
                            <option value="">Select Assign From</option>
                            {givenBy.map((g, i) => <option key={i} value={g}>{g}</option>)}
                        </select>
                    </div>
                </div>

                {/* Doer */}
                <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">
                        Doer's Name <span className="text-red-500">*</span>
                    </label>
                    <select
                        name="doer"
                        value={task.doer}
                        onChange={handleChange}
                        className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white transition-all text-sm"
                    >
                        <option value="">Select Doer</option>
                        {getFilteredDoers().map((d, i) => (
                            <option key={i} value={typeof d === 'string' ? d : d.user_name}>
                                {typeof d === 'string' ? d : d.user_name}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Description, Reference & Voice Note */}
                <div className="space-y-3">
                    <div className="flex justify-between items-center -mb-1">
                        <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide flex items-center gap-2">
                            Task Description <span className="text-red-500">*</span>
                        </label>
                        <select
                            value="none"
                            onChange={(e) => {
                                if (e.target.value === 'none') return;
                                const newRefs = [...(task.references || []), { id: Date.now() + Math.random(), type: e.target.value, link: "", file: null }];
                                onUpdate(task.id, { references: newRefs });
                            }}
                            className="text-[10px] font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded px-2 py-1 outline-none cursor-pointer transition-colors"
                        >
                            <option value="none">+ Add Reference</option>
                            <option value="image">Image (Upload)</option>
                            <option value="video">Video (Link)</option>
                            <option value="pdf">PDF (Link)</option>
                            <option value="link">Web Link</option>
                            <option value="rule">Rule (Text)</option>
                        </select>
                    </div>
                    {task.references && task.references.map((ref, i) => {
                        const ytId = getYouTubeId(ref.link);
                        return (
                            <div key={ref.id} className={`p-2.5 border rounded-xl flex flex-col sm:flex-row gap-2 sm:items-center mt-2 group relative transition-all ${ytId ? 'bg-red-50 border-red-200 shadow-sm' : 'bg-blue-50 border-blue-200'}`}>
                                <span className={`text-[10px] font-black flex-shrink-0 uppercase tracking-widest w-20 flex items-center gap-1.5 ${ytId ? 'text-red-700' : 'text-blue-700'}`}>
                                    {(ytId || ref.type === 'video') && <Play size={10} fill="currentColor" />}
                                    {ytId || ref.type === 'video' ? 'Video:' : `${ref.type}:`}
                                </span>
                                {ref.type === 'image' ? (
                                    <div className="flex-1 flex items-center gap-2">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => {
                                                const newRefs = [...task.references];
                                                newRefs[i].file = e.target.files[0];
                                                onUpdate(task.id, { references: newRefs });
                                            }}
                                            className="text-[10px] w-full text-blue-700 file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-[10px] file:font-black file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer uppercase tracking-wider"
                                        />
                                    </div>
                                ) : (
                                    <div className="flex-1 flex items-center gap-2">
                                        <input
                                            type={ref.type === 'rule' ? "text" : "url"}
                                            placeholder={ref.type === 'rule' ? "Enter rule description..." : "https://"}
                                            value={ref.link}
                                            onChange={(e) => {
                                                const newRefs = [...task.references];
                                                newRefs[i].link = e.target.value;
                                                onUpdate(task.id, { references: newRefs });
                                            }}
                                            className={`flex-1 w-full px-3 py-1.5 text-xs font-medium bg-white border rounded-lg outline-none transition-all ${ytId ? 'border-red-200 focus:ring-2 focus:ring-red-100 text-red-900' : 'border-blue-200 focus:ring-2 focus:ring-blue-100 text-blue-900'}`}
                                        />
                                    </div>
                                )}
                                <div className="flex items-center gap-1">
                                    {ref.link && (
                                        <button
                                            type="button"
                                            onClick={() => window.open(ref.link, '_blank')}
                                            className={`p-1.5 rounded-lg transition-all ${ytId ? 'text-red-400 hover:bg-red-100 hover:text-red-600' : 'text-blue-400 hover:bg-blue-100 hover:text-blue-600'}`}
                                            title="External Preview"
                                        >
                                            <ExternalLink size={14} />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const newRefs = task.references.filter(r => r.id !== ref.id);
                                            onUpdate(task.id, { references: newRefs });
                                        }}
                                        className="text-red-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors"
                                        title="Remove Reference"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                    <ReactMediaRecorder
                        audio
                        onStop={(blobUrl, blob) => onUpdate(task.id, { recordedAudio: { blobUrl, blob } })}
                        render={({ status, startRecording, stopRecording, clearBlobUrl }) => (
                            <div>
                                {status !== 'recording' && (
                                    <div className="relative mb-3">
                                        <textarea
                                            name="description"
                                            value={task.description}
                                            onChange={handleChange}
                                            rows="3"
                                            placeholder="Enter task description..."
                                            className="w-full p-3 pr-11 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none resize-none bg-gray-50 focus:bg-white transition-all text-sm"
                                        />
                                        <button type="button" onClick={startRecording} className="absolute bottom-2.5 right-2.5 p-1.5 bg-purple-100 text-purple-600 rounded-full hover:bg-purple-200 transition-all" title="Record Voice Note">
                                            <Mic className="w-4 h-4" />
                                        </button>
                                    </div>
                                )}
                                {status === 'recording' && (
                                    <div className="flex items-center justify-between p-3 bg-red-50 border border-red-200 rounded-lg animate-pulse mb-3">
                                        <div className="flex items-center gap-2">
                                            <div className="w-2 h-2 bg-red-500 rounded-full animate-ping" />
                                            <span className="text-red-600 font-bold text-sm">Recording...</span>
                                        </div>
                                        <button type="button" onClick={stopRecording} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold">
                                            <Square className="w-3 h-3" /> Stop
                                        </button>
                                    </div>
                                )}
                                {task.recordedAudio && status !== 'recording' && (
                                    <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs font-bold text-purple-700 flex items-center gap-1.5">
                                                <Mic className="w-3 h-3" /> Voice Note Attached
                                            </span>
                                            <button type="button" onClick={() => { clearBlobUrl(); onUpdate(task.id, { recordedAudio: null }); }} className="text-xs text-red-500 hover:text-red-700 font-bold flex items-center gap-1">
                                                <Trash2 className="w-3 h-3" /> Remove
                                            </button>
                                        </div>
                                        <AudioPlayer url={task.recordedAudio.blobUrl} />
                                    </div>
                                )}
                            </div>
                        )}
                    />
                </div>

                {/* Date, Time, Frequency, Duration */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                        <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Planned Date <span className="text-red-500">*</span></label>
                        <button
                            type="button"
                            onClick={() => !task.dateLocked && onUpdate(task.id, { showCalendar: !task.showCalendar })}
                            className={`w-full px-3 py-2.5 text-left border border-gray-200 rounded-lg bg-gray-50 hover:bg-white focus:ring-2 focus:ring-purple-500 transition-all flex items-center justify-between text-xs ${task.dateLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                            disabled={task.dateLocked}
                        >
                            <span className={task.date ? "text-gray-800" : "text-gray-400"}>
                                {task.date ? formatDate(task.date) : "Select"}
                            </span>
                            <Calendar className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                        </button>
                        {task.showCalendar && (
                            <div className="absolute top-full left-0 mt-1 z-50">
                                <CalendarComponent
                                    date={task.date}
                                    onChange={(d) => onUpdate(task.id, { date: d, showCalendar: false })}
                                    onClose={() => onUpdate(task.id, { showCalendar: false })}
                                />
                            </div>
                        )}
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Time</label>
                        <input
                            type="time"
                            name="time"
                            value={task.time}
                            onChange={handleChange}
                            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-50 focus:ring-2 focus:ring-purple-500 outline-none transition-all text-sm"
                        />
                    </div>                    <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Frequency</label>
                        <select
                            name="frequency"
                            value={task.frequency}
                            onChange={handleChange}
                            disabled={task.frequencyLocked}
                            className={`w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-50 focus:ring-2 focus:ring-purple-500 outline-none transition-all text-xs ${task.frequencyLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                        >
                            {frequencyOptions.map((opt, i) => <option key={i} value={opt}>{opt}</option>)}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Duration
                        </label>
                        <div className="relative">
                            <input
                                type="number"
                                min="1"
                                name="duration"
                                value={task.duration ? task.duration.replace(' MIN', '') : ''}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    onUpdate(task.id, { duration: val ? `${val} MIN` : '' });
                                }}
                                placeholder="e.g. 30"
                                className="w-full pl-3 pr-12 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white transition-all text-sm"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">MIN</span>
                        </div>
                    </div>
                </div>

                {/* Toggles */}
                <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5">
                    <button
                        type="button"
                        onClick={() => onUpdate(task.id, { enableReminders: !task.enableReminders })}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${task.enableReminders ? 'bg-[#FAF5EE] border-[#DECDB8] text-[#5B172E]' : 'bg-[#FAF8F5] border-[#E8DFD3] text-stone-500'}`}
                    >
                        <span className="truncate">Enable Reminders</span>
                        <div className={`w-8 h-4 flex items-center rounded-full p-0.5 transition-colors shrink-0 ${task.enableReminders ? 'bg-[#5B172E]' : 'bg-stone-300'}`}>
                            <div className={`bg-white w-3 h-3 rounded-full shadow transform transition-transform ${task.enableReminders ? 'translate-x-4' : ''}`} />
                        </div>
                    </button>
                    <button
                        type="button"
                        onClick={() => onUpdate(task.id, { requireAttachment: !task.requireAttachment })}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${task.requireAttachment ? 'bg-[#FAF5EE] border-[#DECDB8] text-[#5B172E]' : 'bg-[#FAF8F5] border-[#E8DFD3] text-stone-500'}`}
                    >
                        <span className="truncate">Require Attachment</span>
                        <div className={`w-8 h-4 flex items-center rounded-full p-0.5 transition-colors shrink-0 ${task.requireAttachment ? 'bg-[#5B172E]' : 'bg-stone-300'}`}>
                            <div className={`bg-white w-3 h-3 rounded-full shadow transform transition-transform ${task.requireAttachment ? 'translate-x-4' : ''}`} />
                        </div>
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function ChecklistTask({ mode = "checklist" }) {
    // Same assignment form for both modules. Delegation saves to the delegation table and has no one-time frequency.
    const isDelegation = mode === "delegation";
    const ONE_TIME = "One Time (No Recurrence)";
    const frequencyOptions = isDelegation ? [ONE_TIME] : FREQUENCY_OPTIONS.filter((o) => o !== ONE_TIME);
    const initialFrequency = isDelegation ? ONE_TIME : "Daily";
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { showToast } = useMagicToast();
    const { department, doerName, givenBy } = useSelector((state) => state.assignTask);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState("");
    const [holidays, setHolidays] = useState([]);

    // Per-task list
    const [tasks, setTasks] = useState([
        {
            ...defaultTask(initialFrequency),
            frequencyLocked: isDelegation,
            givenBy: (localStorage.getItem("role")?.toUpperCase() === "HOD" || localStorage.getItem("role")?.toLowerCase() === "user" || (localStorage.getItem("role")?.toLowerCase() === "admin" && localStorage.getItem("user-name")?.toLowerCase() !== "admin")) ? localStorage.getItem("user-name") : ""
        }
    ]);
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [allGeneratedTasks, setAllGeneratedTasks] = useState([]);

    useEffect(() => {
        const fetchHolidays = async () => {
            const { data } = await supabase.from('holidays').select('holiday_date');
            if (data) setHolidays(data.map(h => h.holiday_date));
        };
        fetchHolidays();
        dispatch(uniqueDepartmentData());
        dispatch(uniqueDoerNameData());
        dispatch(uniqueGivenByData());
        dispatch(customDropdownDetails());

        // Handle URL parameters for pre-filling
        const params = new URLSearchParams(window.location.search);
        const dateParam = params.get('date');
        const typeParam = params.get('type');

        // Checklist has no One Time frequency; one-time tasks belong to Delegation
        if (typeParam === 'delegation' && !isDelegation) {
            navigate('/checklist/assign-delegation' + window.location.search, { replace: true });
            return;
        }

        if (dateParam) {
            // Use T00:00:00 to ensure date is parsed as local time correctly
            const parsedDate = new Date(dateParam + 'T00:00:00');
            setTasks(prev => {
                const newTasks = [...prev];
                if (newTasks.length > 0) {
                    newTasks[0] = {
                        ...newTasks[0],
                        date: isNaN(parsedDate.getTime()) ? null : parsedDate,
                        dateLocked: true,
                    };
                }
                return newTasks;
            });
        }
    }, [dispatch]);

    const updateTask = (id, updates) => setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    const addTask = () => setTasks(prev => {
        const lastTask = prev[prev.length - 1];
        return [...prev, {
            ...defaultTask(initialFrequency),
            frequencyLocked: isDelegation,
            department: lastTask?.department || "",
            givenBy: (localStorage.getItem("role")?.toUpperCase() === "HOD" || localStorage.getItem("role")?.toLowerCase() === "user" || (localStorage.getItem("role")?.toLowerCase() === "admin" && localStorage.getItem("user-name")?.toLowerCase() !== "admin")) ? localStorage.getItem("user-name") : (lastTask?.givenBy || ""),
            doer: lastTask?.doer || ""
        }];
    });
    const removeTask = (id) => setTasks(prev => prev.filter(t => t.id !== id));

    const freqMap = {
        "One Time (No Recurrence)": "one-time",
        "Alternate Day": "alternate-day",
        "Daily": "daily",
        "Weekly": "weekly",
        "Fortnight": "fortnight",
        "Monthly": "monthly",
        "Quarterly": "quarterly",
        "Half Yearly": "half-yearly",
        "Yearly": "yearly"
    };

    const getLocalDateString = (date) => {
        if (!date) return "";
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const generateDatesForTask = async (task) => {
        const freqKey = freqMap[task.frequency] || "one-time";
        const dates = [];
        const startDate = task.date;
        const time = task.time;

        const endDate = new Date(startDate);
        if (freqKey === "one-time") {
            // Just check the start date
        } else {
            endDate.setFullYear(endDate.getFullYear() + 1);
        }

        const { data: workingData } = await supabase
            .from('working_day_calender')
            .select('working_date')
            .gte('working_date', getLocalDateString(startDate))
            .lte('working_date', getLocalDateString(endDate));

        const workingDaySet = new Set(workingData?.map(d => d.working_date) || []);
        const hasCalendarEntries = workingDaySet.size > 0;
        const isHoliday = (d) => holidays.includes(getLocalDateString(d));
        // If working_day_calender has records, check it; otherwise treat non-Sundays and non-holidays as working days
        const isWorkingDay = (d) => d.getDay() !== 0; // only Sunday is a weekly off
        const toLocalISO = (d) => `${getLocalDateString(d)}T${time}:00`;
        const addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };

        if (freqKey === "one-time") {
            const d = new Date(startDate);
            const _dateStr = getLocalDateString(d);

            // Check if it's a holiday OR not a working day
            if (isHoliday(d) || !isWorkingDay(d)) {
                return []; // Return empty to prevent assignment
            }

            dates.push(toLocalISO(d));
            return dates;
        }

        if (freqKey === 'daily' || freqKey === 'alternate-day') {
            const validDays = [];
            let d = new Date(startDate);
            while (d <= endDate) {
                if (!isHoliday(d) && isWorkingDay(d)) validDays.push(new Date(d));
                d.setDate(d.getDate() + 1);
            }
            if (freqKey === 'daily') validDays.forEach(day => dates.push(toLocalISO(day)));
            else validDays.forEach((day, i) => { if (i % 2 === 0) dates.push(toLocalISO(day)); });
        } else {
            let current = new Date(startDate);
            let attempts = 0;
            while (current <= endDate && attempts < 1000) {
                attempts++;

                // For other frequencies, shift to next working day if current is bad
                let target = new Date(current);
                while (target <= endDate && (isHoliday(target) || !isWorkingDay(target))) {
                    target.setDate(target.getDate() + 1);
                }

                if (target <= endDate) {
                    dates.push(toLocalISO(target));
                }

                if (freqKey === 'weekly') current = addDays(current, 7);
                else if (freqKey === 'fortnight') current = addDays(current, 14);
                else if (freqKey === 'monthly') current.setMonth(current.getMonth() + 1);
                else if (freqKey === 'quarterly') current.setMonth(current.getMonth() + 3);
                else if (freqKey === 'half-yearly') current.setMonth(current.getMonth() + 6);
                else if (freqKey === 'yearly') current.setFullYear(current.getFullYear() + 1);
                else break;
            }
        }
        return dates;
    };

    const handlePreview = async () => {
        setIsSubmitting(true);
        try {
            // Parallel Validation
            const validationResults = await Promise.all(tasks.map(async (t, i) => {
                if (!t.department || !t.givenBy) {
                    return { success: false, message: `Task ${i + 1}: Please select Department and Assign From.` };
                }
                if (!t.doer || !t.date || (!t.description && !t.recordedAudio && (!t.references || t.references.length === 0))) {
                    return { success: false, message: `Task ${i + 1}: Please fill in Doer, Date, and at least one instructional detail (Desc, Voice Note, or Reference).` };
                }

                if (t.references && t.references.length > 0) {
                    for (const ref of t.references) {
                        if (ref.type === 'image' && !ref.file) {
                            return { success: false, message: `Task ${i + 1}: Please upload the Image file for the Reference.` };
                        }
                        if (['video', 'pdf', 'link', 'rule'].includes(ref.type) && !ref.link) {
                            return { success: false, message: `Task ${i + 1}: Please provide valid ${ref.type === 'rule' ? 'text content' : 'web link'} for the ${ref.type.toUpperCase()} Reference.` };
                        }
                    }
                }

                if (t.frequency === "One Time (No Recurrence)") {
                    const dateStr = formatDateISO(t.date);
                    const isH = holidays.includes(dateStr);
                    const { data: isW } = await supabase.from('working_day_calender').select('working_date').eq('working_date', dateStr).maybeSingle();

                    // If working_day_calender has explicit entry or is unseeded (default non-Sunday is working day)
                    const dateObj = new Date(t.date);
                    const isSunday = dateObj.getDay() === 0;
                    const isWorking = !isSunday;

                    if (isH || !isWorking) {
                        return { success: false, message: `Task ${i + 1}: The selected date (${dateStr}) is a ${isH ? 'holiday' : 'non-working day'}. Please select a different working day.` };
                    }
                }
                return { success: true };
            }));

            const failedValidation = validationResults.find(r => !r.success);
            if (failedValidation) {
                showToast(failedValidation.message, 'error');
                setIsSubmitting(false);
                return;
            }

            // Task Generation in Parallel
            const generationPromises = tasks.map(async (task) => {
                const dates = await generateDatesForTask(task);
                const freqKey = freqMap[task.frequency] || "one-time";
                return dates.map(dueDate => ({
                    ...task,
                    dueDate,
                    frequency: freqKey
                }));
            });

            const allResultsArrays = await Promise.all(generationPromises);
            const allTasks = allResultsArrays.flat();

            if (allTasks.length === 0) {
                showToast("No valid tasks generated based on calendar and holidays. If assigning for future dates, please ensure the Working Day Calendar is filled for that month.", "error");
                return;
            }
            setAllGeneratedTasks(allTasks);
            setShowPreviewModal(true);
        } catch (err) {
            console.error(err);
            showToast("Error generating preview: " + err.message, "error");
        } finally {
            setIsSubmitting(false);
        }
    };

    const confirmSubmission = async () => {
        for (let i = 0; i < tasks.length; i++) {
            const t = tasks[i];
            if (!t.department || !t.givenBy) {
                showToast(`Task ${i + 1}: Please select Department and Assign From.`, "warning");
                return;
            }
            if (!t.doer || !t.date || (!t.description && !t.recordedAudio && (!t.references || t.references.length === 0))) {
                showToast(`Task ${i + 1}: Please fill in Doer, Date, and at least one instructional detail (Desc, Voice Note, or Reference).`, "warning");
                return;
            }

            if (t.references && t.references.length > 0) {
                for (const ref of t.references) {
                    if (ref.type === 'image' && !ref.file) {
                        showToast(`Task ${i + 1}: Please upload the Image file for the Reference.`, "warning");
                        return;
                    }
                    if (['video', 'pdf', 'link', 'rule'].includes(ref.type) && !ref.link) {
                        showToast(`Task ${i + 1}: Please provide valid ${ref.type === 'rule' ? 'text content' : 'web link'} for the ${ref.type.toUpperCase()} Reference.`, "warning");
                        return;
                    }
                }
            }

            // Holiday & Working Day check for one-time tasks (matches handlePreview validation)
            if (t.frequency === "One Time (No Recurrence)") {
                const dateStr = formatDateISO(t.date);
                const isH = holidays.includes(dateStr);

                // Fetch working day status for this specific date
                const { data: isW } = await supabase
                    .from('working_day_calender')
                    .select('working_date')
                    .eq('working_date', dateStr)
                    .maybeSingle();

                const dateObj = new Date(t.date);
                const isSunday = dateObj.getDay() === 0;
                const isWorking = !isSunday;

                if (isH || !isWorking) {
                    showToast(`Task ${i + 1}: The selected date (${dateStr}) is a ${isH ? 'holiday' : 'non-working day'}. Please select a different working day.`, "error");
                    setIsSubmitting(false);
                    return;
                }
            }
        }

        setIsSubmitting(true);
        try {
            // 1. Parallelize Audio Uploads
            const audioUploadPromises = tasks.map(async (task) => {
                if (task.recordedAudio && task.recordedAudio.blob) {
                    const fileName = `voice-notes/${Date.now()}-${Math.random().toString(36).substring(7)}.webm`;
                    const { error: uploadError } = await supabase.storage
                        .from('audio-recordings')
                        .upload(fileName, task.recordedAudio.blob, {
                            contentType: task.recordedAudio.blob.type || 'audio/webm',
                            upsert: false
                        });

                    if (uploadError) throw new Error(`Audio Upload Error: ${uploadError.message}`);

                    const { data: publicUrlData } = supabase.storage.from('audio-recordings').getPublicUrl(fileName);
                    return { id: task.id, audioUrl: publicUrlData.publicUrl };
                }
                return { id: task.id, audioUrl: null };
            });

            const uploadedAudioResults = await Promise.all(audioUploadPromises);
            const audioUrlMap = uploadedAudioResults.reduce((map, item) => {
                map[item.id] = item.audioUrl;
                return map;
            }, {});

            // 1.5 Parallelize Instruction Uploads
            const instructionUploadPromises = tasks.map(async (task) => {
                const resultsUrls = [];
                const resultsTypes = [];

                if (task.references && task.references.length > 0) {
                    for (const ref of task.references) {
                        if (ref.type === 'image' && ref.file) {
                            const ext = ref.file.name.split('.').pop();
                            const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`;
                            const { error: uploadError } = await supabase.storage
                                .from('task-instructions')
                                .upload(fileName, ref.file, { upsert: false });
                            if (uploadError) throw new Error(`Reference Upload Error: ${uploadError.message}`);
                            const { data: publicUrlData } = supabase.storage.from('task-instructions').getPublicUrl(fileName);

                            resultsUrls.push(publicUrlData.publicUrl);
                            resultsTypes.push(ref.type);
                        } else if (['video', 'pdf', 'link', 'rule'].includes(ref.type) && ref.link) {
                            resultsUrls.push(ref.link);
                            resultsTypes.push(ref.type);
                        }
                    }
                }

                let finalUrl = null;
                let finalType = null;
                if (resultsUrls.length > 0) {
                    finalUrl = JSON.stringify(resultsUrls);
                    finalType = JSON.stringify(resultsTypes);
                }

                return { id: task.id, instructionUrl: finalUrl, instructionType: finalType };
            });

            const uploadedInstructionResults = await Promise.all(instructionUploadPromises);
            const instructionUrlMap = uploadedInstructionResults.reduce((map, item) => {
                map[item.id] = item;
                return map;
            }, {});

            // 2. Generate all occurrences
            const allTasksToSubmit = [];
            for (const task of tasks) {
                const dates = await generateDatesForTask(task);
                const freqKey = freqMap[task.frequency] || "one-time";
                const audioUrl = audioUrlMap[task.id];
                const instructionData = instructionUrlMap[task.id] || {};

                for (const dueDate of dates) {
                    allTasksToSubmit.push({
                        department: task.department,
                        givenBy: task.givenBy,
                        doer: task.doer,
                        task_description: task.description,
                        audio_url: audioUrl,
                        instruction_attachment_url: instructionData.instructionUrl || null,
                        instruction_attachment_type: instructionData.instructionType || null,
                        frequency: freqKey,
                        duration: task.duration || null,
                        enableReminders: task.enableReminders,
                        requireAttachment: task.requireAttachment,
                        dueDate,
                        // originalStartDate = the admin-selected start date (same for all occurrences)
                        originalStartDate: formatDateISO(task.date) + `T${task.time || "09:00"}:00`,
                        status: "pending"
                    });
                }
            }

            if (allTasksToSubmit.length === 0) {
                showToast("No tasks to submit.", "warning");
                setIsSubmitting(false);
                return;
            }

            // 3. Chunked Database Inserts (100 per chunk)
            const CHUNK_SIZE = 100;
            const insertedTasks = [];

            for (let i = 0; i < allTasksToSubmit.length; i += CHUNK_SIZE) {
                const chunk = allTasksToSubmit.slice(i, i + CHUNK_SIZE);
                const result = await dispatch(assignTaskInTable({ tasks: chunk, table: isDelegation ? "delegation" : null }));
                if (result.error) throw new Error(result.error.message || "Failed to assign tasks in chunk " + (Math.floor(i / CHUNK_SIZE) + 1));
                if (result.payload) {
                    // Normalize results if it's nested
                    const data = result.payload;
                    insertedTasks.push(...(Array.isArray(data) ? data : [data]));
                }
            }

            // 4. Send WhatsApp notifications
            try {
                if (!isWhatsAppConnected()) {
                    showToast("WhatsApp notifications are currently disabled. They will be enabled later.", "info");
                }

                // Build a reverse map from freqKey -> human-readable label
                const freqKeyToLabel = Object.fromEntries(
                    Object.entries(freqMap).map(([label, key]) => [key, label])
                );

                if (insertedTasks && insertedTasks.length > 0) {
                    // Send one notification per unique UI task (not per occurrence)
                    const notifiedDoers = new Set();
                    for (const uiTask of tasks) {
                        const freqKey = freqMap[uiTask.frequency]?.toLowerCase();
                        const t = insertedTasks.find(it =>
                            (it.name === uiTask.doer) &&
                            (!it.frequency || it.frequency?.toLowerCase() === freqKey || freqKey === "one-time") &&
                            ((it.task_description || "") === (uiTask.description || "") || (audioUrlMap[uiTask.id] && it.audio_url === audioUrlMap[uiTask.id]))
                        );

                        if (t && !notifiedDoers.has(`${t.name}-${uiTask.id}`)) {
                            notifiedDoers.add(`${t.name}-${uiTask.id}`);

                            const isOneTime = (t.frequency?.toLowerCase().includes('one time') ||
                                t.frequency?.toLowerCase().includes('one-time') ||
                                t.frequency?.toLowerCase().includes('no recurrence'));

                            // Use human-readable frequency label for the template {{6}} variable
                            const frequencyLabel = freqKeyToLabel[t.frequency?.toLowerCase()] || uiTask.frequency || t.frequency || 'N/A';

                            await sendTaskAssignmentNotification({
                                doerName: t.name,
                                taskId: t.task_id || t.id,
                                description: t.task_description || (t.instruction_attachment_url ? `📎 Reference(s) Provided` : ''),
                                audioUrl: t.audio_url,
                                startDate: new Date(t.task_start_date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
                                givenBy: t.given_by,
                                department: t.department,
                                duration: t.duration,
                                // For delegation (new_task_assign template): human-readable frequency for {{6}} basis
                                frequency: frequencyLabel,
                                enableReminders: t.enable_reminder === 'yes' || t.enable_reminder === true,
                                requireAttachment: t.require_attachment === 'yes' || t.require_attachment === true,
                                taskType: (isDelegation || isOneTime) ? 'delegation' : 'checklist'
                            });
                        }
                    }
                }
            } catch (whatsappError) {
                console.error('WhatsApp notification error:', whatsappError);
            }

            showToast(`Successfully assigned ${allTasksToSubmit.length} task(s)!`, 'success');
            setTasks([{ ...defaultTask(initialFrequency), frequencyLocked: isDelegation }]);
            setShowPreviewModal(false);
            setTimeout(() => navigate('/checklist/admin'), 2000);
        } catch (e) {
            console.error("Submission error", e);
            showToast(`Failed to assign tasks: ${e.message || "Unknown error"}`, 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AdminLayout>
            <div className="max-w-3xl mx-auto p-1 sm:p-4">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4 pb-3 border-b border-[#E8DFD3]">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 bg-[#5B172E] rounded-xl text-[#C5A059] shadow-xs shrink-0">
                            <ClipboardList size={18} />
                        </div>
                        <div className="min-w-0">
                            <h1 className="font-serif text-lg sm:text-xl font-bold text-[#431021] leading-tight truncate">{isDelegation ? "Delegation Task Assignment" : "Checklist Task Assignment"}</h1>
                            <p className="text-xs text-stone-500 mt-0.5">Assign one or multiple tasks at once</p>
                        </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => navigate('/checklist/bulk-import')}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#DECDB8] text-[#5B172E] font-bold rounded-xl shadow-2xs hover:bg-[#FAF5EE] transition-all text-xs cursor-pointer"
                        >
                            <Database size={14} className="text-[#9B783E]" />
                            Bulk Import
                        </button>
                        <button type="button" onClick={() => navigate('/checklist/assign-task')} className="p-1.5 text-stone-400 hover:text-[#5B172E] hover:bg-[#F3ECE2] rounded-xl transition-all cursor-pointer">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Success Message */}
                {successMessage && (
                    <div className="mb-5 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <CheckCircle2 size={18} />
                            <span className="font-bold text-sm">{successMessage}</span>
                        </div>
                        <button onClick={() => setSuccessMessage("")} className="text-green-600 hover:text-green-800 font-bold text-lg">×</button>
                    </div>
                )}

                {/* Task Cards */}
                <div className="space-y-4">
                    {tasks.map((task, index) => (
                        <TaskCard
                            key={task.id}
                            task={task}
                            index={index}
                            total={tasks.length}
                            department={department}
                            doerName={doerName}
                            givenBy={givenBy}
                            frequencyOptions={frequencyOptions}
                            dispatch={dispatch}
                            onUpdate={updateTask}
                            onRemove={removeTask}
                        />
                    ))}
                </div>

                {/* Add Another Task */}
                <button
                    type="button"
                    onClick={addTask}
                    className="mt-3.5 w-full flex items-center justify-center gap-2 py-2.5 border-2 border-dashed border-[#DECDB8] text-[#5B172E] font-bold text-xs sm:text-sm rounded-2xl hover:border-[#5B172E] hover:bg-[#FAF5EE]/60 transition-all duration-200 group cursor-pointer"
                >
                    <Plus className="w-4 h-4 text-[#9B783E] group-hover:scale-110 transition-transform" />
                    Add Another Task
                </button>

                {/* Summary & Submit */}
                <div className="mt-3.5 bg-white rounded-2xl border border-[#E8DFD3] shadow-xs p-3.5 sm:p-4">
                    <div className="flex items-center justify-between mb-3">
                        <div>
                            <p className="text-xs sm:text-sm font-bold text-[#431021]">{tasks.length} task{tasks.length !== 1 ? 's' : ''} ready to assign</p>
                            <p className="text-[11px] text-stone-400 mt-0.5">Recurring tasks will generate multiple entries</p>
                        </div>
                        <div className="text-right">
                            <span className="text-xl sm:text-2xl font-serif font-bold text-[#5B172E]">{tasks.length}</span>
                            <p className="text-[11px] text-stone-400">Entries</p>
                        </div>
                    </div>
                    <div className="flex flex-col xs:flex-row gap-2.5">
                        <button
                            type="button"
                            onClick={() => navigate('/checklist/assign-task')}
                            className="xs:flex-1 py-2.5 bg-[#FAF6F0] border border-[#E8DFD3] text-stone-700 font-bold text-xs sm:text-sm rounded-xl hover:bg-[#F3ECE2] transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <X className="w-4 h-4" /> Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handlePreview}
                            disabled={isSubmitting}
                            className="xs:flex-[2] py-2.5 bg-[#5B172E] hover:bg-[#431021] text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm transform transition-all active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                        >
                            {isSubmitting ? (
                                <><Loader2 size={16} className="animate-spin" /> Generating...</>
                            ) : (
                                <><Calendar size={16} className="text-[#C5A059]" /> Preview Tasks</>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Preview Modal */}
            {showPreviewModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[70] p-2.5 sm:p-4 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden">
                        <div className="p-4 sm:p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-2xl shrink-0">
                            <h3 className="text-base sm:text-lg font-bold text-gray-800">Confirm Task Assignment</h3>
                            <button onClick={() => setShowPreviewModal(false)} className="p-2 hover:bg-gray-200 rounded-full transition-all">
                                <X className="h-5 w-5 text-gray-500" />
                            </button>
                        </div>
                        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
                            <div className="mb-4 bg-purple-50 text-purple-800 p-3 sm:p-4 rounded-xl flex items-start gap-3">
                                <FileCheck className="h-5 w-5 mt-0.5 flex-shrink-0" />
                                <div>
                                    <p className="font-bold">Summary</p>
                                    <p className="text-sm">You are about to assign <span className="font-bold">{allGeneratedTasks.length}</span> task(s) across {tasks.length} entries.</p>
                                    <p className="text-xs mt-1 opacity-80">Recurring tasks are filtered based on holidays and working day calendar.</p>
                                </div>
                            </div>
                            <div className="space-y-2">
                                {allGeneratedTasks.slice(0, 20).map((task, index) => (
                                    <div key={index} className="flex flex-wrap items-center gap-2 sm:gap-3 p-3 border border-gray-100 rounded-xl hover:bg-gray-50 text-sm">
                                        <Calendar className="h-4 w-4 text-gray-400 flex-shrink-0" />
                                        <span className="font-medium text-gray-700">
                                            {new Date(task.dueDate).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                                        </span>
                                        <span className="text-gray-400">—</span>
                                        <div className="flex flex-col">
                                            <span className="text-gray-600 text-xs font-bold">{task.doer}</span>
                                            <div className="flex items-center gap-2">
                                                {task.description && (
                                                    <span className="text-[10px] text-gray-400 truncate max-w-[150px]">
                                                        {task.description}
                                                    </span>
                                                )}
                                                {task.recordedAudio && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] text-purple-600 font-bold bg-purple-50 px-1.5 py-0.5 rounded">
                                                        <Mic className="h-3 w-3" /> Voice
                                                    </span>
                                                )}
                                                {task.instructionType !== 'none' && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded">
                                                        <FileCheck className="h-3 w-3" /> Refer
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="ml-auto text-[10px] bg-gray-100 px-2 py-0.5 rounded text-gray-500 uppercase font-black">
                                            {task.frequency}
                                        </span>
                                    </div>
                                ))}
                                {allGeneratedTasks.length > 20 && (
                                    <p className="text-center text-sm text-gray-400 py-2">...and {allGeneratedTasks.length - 20} more tasks</p>
                                )}
                            </div>
                        </div>
                        <div className="p-5 border-t border-gray-100 flex gap-3 rounded-b-2xl bg-gray-50">
                            <button onClick={() => setShowPreviewModal(false)} className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-gray-600 font-bold hover:bg-gray-100 transition-colors">
                                Edit Details
                            </button>
                            <button
                                onClick={confirmSubmission}
                                disabled={isSubmitting}
                                className="flex-1 py-3 px-4 rounded-xl bg-purple-600 text-white font-bold hover:bg-purple-700 transition-colors shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {isSubmitting ? <><Loader2 size={16} className="animate-spin" /> Assigning...</> : <><Save size={16} /> Confirm & Assign</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
