import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyC_ZO-tOoK9qg8xyjf7S4Iha65Z9hGg3qg",
  authDomain: "vivis-express.firebaseapp.com",
  projectId: "vivis-express",
  storageBucket: "vivis-express.firebasestorage.app",
  messagingSenderId: "114354822566",
  appId: "1:114354822566:web:05cd9827c300925bc1c367"
};

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

const vapidKey = "BNxV5eZ3Gx4UgM5rkMqfiRe4JSLP8b2vKB9Ao_0dnWo9HGNM-lR5aVeSKU14L2WeZmAFpKylfqvGa32LC7VCIb0";

async function activerNotifications() {
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const token = await getToken(messaging, { vapidKey });
      console.log("Jeton d'enregistrement FCM :", token);
      // Envoyez ce jeton à votre base de données / serveur pour cibler cet utilisateur.
    } else {
      console.log("Permission de notification refusée.");
    }
  } catch (error) {
    console.error("Erreur lors de la récupération du jeton :", error);
  }
}

// Lancer le processus
activerNotifications();

// Gérer les notifications reçues au premier plan (onglet actif)
onMessage(messaging, (payload) => {
  console.log("Notification au premier plan :", payload);
  alert(`${payload.notification.title} : ${payload.notification.body}`);
});
