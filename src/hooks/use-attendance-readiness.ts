import { useEffect, useState } from "react";

/** Connectivity is advisory; it is not proof that a server request will succeed. */
export function useAttendanceReadiness() {
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const locate = () => new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("متصفحك لا يدعم تحديد الموقع")); return; }
    navigator.geolocation.getCurrentPosition(resolve, error => {
      reject(new Error(error.code === 1 ? "السماح بالموقع مرفوض؛ راجع إعدادات المتصفح" : error.code === 3 ? "انتهت مهلة تحديد الموقع؛ حاول مرة أخرى" : "تعذر تحديد الموقع؛ حاول في مكان مفتوح"));
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  return { online, locate };
}