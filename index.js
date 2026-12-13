import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
    getFirestore,
    collection,
    query,
    where,
    getDocs,
    addDoc
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAgggGVm5GM14pjeLhGUTGLQf7NFmuzon8",
    authDomain: "agreement-545d5.firebaseapp.com",
    projectId: "agreement-545d5",
    storageBucket: "agreement-545d5.firebasestorage.app",
    messagingSenderId: "13682199073",
    appId: "1:13682199073:web:4a45f594a814f3a8f73160",
    measurementId: "G-N0NCRCPRY9"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let currentStudent = null;

function getLocalCalendarDate(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatCalendarDisplay(isoDateStr) {
    if (!isoDateStr) return "";
    const parts = isoDateStr.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDateStr;
    const [year, month, day] = parts;
    const localDate = new Date(year, month - 1, day);
    return localDate.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

function updateHeaderCalendarBadge() {
    const dateBadge = document.getElementById("current-date");
    if (!dateBadge) return;
    const todayIso = getLocalCalendarDate(new Date());
    dateBadge.textContent = formatCalendarDisplay(todayIso);
}

function scheduleEvery24Hours() {
    updateHeaderCalendarBadge();

    const now = new Date();
    const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0, 0, 0, 0
    );
    const msUntilMidnight = Math.max(0, nextMidnight - now);

    setTimeout(() => {
        updateHeaderCalendarBadge();
        setInterval(updateHeaderCalendarBadge, 24 * 60 * 60 * 1000);
    }, msUntilMidnight);
}

window.getPortalCalendarDate = function() {
    return getLocalCalendarDate(new Date());
};

document.addEventListener("DOMContentLoaded", () => {
    scheduleEvery24Hours();
    if (typeof lucide !== "undefined") lucide.createIcons();
});

// Verify strictly by ID code in `student_registrations`
window.verifyStudent = async function(event) {
    event.preventDefault();
    const inputVal = document.getElementById("studentCodeInput").value.trim();

    if (!inputVal) {
        showToast("Please enter a student ID code.", "error");
        return;
    }

    try {
        const querySnapshot = await getDocs(collection(db, "student_registrations"));
        let matchedStudent = null;
        const searchUpper = inputVal.toUpperCase();

        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();

            // Match strictly against ID code
            if (data.id && String(data.id).toUpperCase() === searchUpper) {
                matchedStudent = { firestoreId: docSnap.id, ...data };
            }
        });

        if (!matchedStudent) {
            showToast("Student ID code not found in database.", "error");
            return;
        }

        currentStudent = matchedStudent;
        currentStudent.normalizedId = String(currentStudent.id || "").toUpperCase();

        const studentName = currentStudent.fullName || `${currentStudent.firstName || ""} ${currentStudent.lastName || ""}`.trim() || "Student";

        document.getElementById("display-student-name").innerText = studentName;
        document.getElementById("display-student-grade").innerText = currentStudent.grade || "N/A";
        document.getElementById("display-student-id").innerText = currentStudent.id || "N/A";
        document.getElementById("header-student-name").innerText = studentName;

        updateHeaderCalendarBadge();

        document.getElementById("step-login").classList.add("hidden");
        document.getElementById("step-messaging").classList.remove("hidden");
        document.getElementById("student-badge").classList.remove("hidden");
        document.getElementById("student-badge").classList.add("flex");

        showToast(`Welcome back, ${studentName}!`, "success");
        await fetchStudentMessages();

    } catch (error) {
        console.error("Verification error:", error);
        showToast("Error querying database.", "error");
    }
};

window.sendStudentMessage = async function(event) {
    event.preventDefault();
    if (!currentStudent) return;

    const subjectInput = document.getElementById("messageSubject");
    const topicInput = document.getElementById("messageTopic");
    const dateInput = document.getElementById("messageDate");
    const messageInput = document.getElementById("messageText");

    const subject = subjectInput ? subjectInput.value.trim() : "";
    const topic = topicInput ? topicInput.value.trim() : "";
    const calendarDate = (dateInput && dateInput.value)
        ? dateInput.value
        : getLocalCalendarDate(new Date());
    const content = messageInput ? messageInput.value.trim() : "";

    if (!content) return;

    const studentIdQuery = currentStudent.normalizedId || String(currentStudent.id || "").toUpperCase();

    const payload = {
        id: studentIdQuery,
        studentName: currentStudent.fullName || `${currentStudent.firstName || ""} ${currentStudent.lastName || ""}`.trim(),
        grade: currentStudent.grade || "N/A",
        subject,
        topic,
        date: calendarDate,
        message: content,
        createdAt: new Date().toISOString(),
        sender: "student"
    };

    try {
        await addDoc(collection(db, "student_communications"), payload);
        if (subjectInput) subjectInput.value = "";
        if (topicInput) topicInput.value = "";
        if (messageInput) messageInput.value = "";
        showToast("Message sent to teacher!", "success");
        await fetchStudentMessages();
    } catch (error) {
        console.error("Sending message error:", error);
        showToast("Failed to send message.", "error");
    }
};

async function fetchStudentMessages() {
    if (!currentStudent) return;
    const container = document.getElementById("student-messages-list");

    try {
        const studentIdQuery = currentStudent.normalizedId || String(currentStudent.id || "").toUpperCase();
        const q = query(
            collection(db, "student_communications"),
            where("id", "==", studentIdQuery)
        );
        const querySnapshot = await getDocs(q);

        let messages = [];
        querySnapshot.forEach((docSnap) => {
            messages.push(docSnap.data());
        });

        messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

        if (messages.length === 0) {
            container.innerHTML = `<p class="text-xs text-slate-400 italic text-center py-4">No messages yet.</p>`;
            return;
        }

        container.innerHTML = messages.map(msg => {
            const isTeacher = msg.sender === "admin" || msg.sender === "teacher";
            const msgDate = msg.date || getLocalCalendarDate(new Date(msg.createdAt));
            const metaParts = [];

            if (msg.subject) metaParts.push(`<span class="font-semibold text-indigo-700">${escapeHtml(msg.subject)}</span>`);
            if (msg.topic) metaParts.push(`<span>${escapeHtml(msg.topic)}</span>`);
            metaParts.push(`<span class="font-medium text-indigo-600">${escapeHtml(msgDate)}</span>`);

            return `
                <div class="message-bubble ${isTeacher ? "bg-indigo-50 border-indigo-200 text-indigo-900 ml-4" : "bg-white border-slate-200 text-slate-800 mr-4"} border rounded-xl p-3 text-xs shadow-sm">
                    <div class="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                        <span class="font-bold ${isTeacher ? "text-indigo-600" : "text-slate-600"}">
                            ${isTeacher ? "Teacher Response" : "You"}
                        </span>
                        <span>${new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 border-b border-slate-100 pb-1 mb-1.5">
                        ${metaParts.join(" • ")}
                    </div>
                    <p class="whitespace-pre-wrap">${escapeHtml(msg.message)}</p>
                </div>
            `;
        }).join("");

        container.scrollTop = container.scrollHeight;

    } catch (error) {
        console.error("Error fetching messages:", error);
    }
}

window.logoutStudent = function() {
    currentStudent = null;
    document.getElementById("studentCodeInput").value = "";
    document.getElementById("step-login").classList.remove("hidden");
    document.getElementById("step-messaging").classList.add("hidden");
    document.getElementById("student-badge").classList.add("hidden");
    showToast("Logged out.", "info");
};

function escapeHtml(text) {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return String(text).replace(/[&<>"']/g, m => map[m]);
}

function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    const toastMsg = document.getElementById("toast-message");
    const toastIcon = document.getElementById("toast-icon");

    if (!toast || !toastMsg) return;
    toastMsg.innerText = message;
    if (toastIcon) {
        toastIcon.setAttribute("data-lucide", type === "error" ? "alert-circle" : "check-circle-2");
        if (typeof lucide !== "undefined") lucide.createIcons();
    }

    toast.classList.remove("translate-x-full");
    setTimeout(() => toast.classList.add("translate-x-full"), 3500);
}
