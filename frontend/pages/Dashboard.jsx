import { useState } from "react";
import Sidebar from "../src/components/Sidebar";
import { FiMessageCircle } from "react-icons/fi";

export default function Dashboard() {
  const [selectedRoom, setSelectedRoom] = useState(null);
  // const [showCreateRoom, setShowCreateRoom] = useState(false);

  return (
    <div className="theme-dashboard h-[100dvh] overflow-hidden md:p-4">
      <div className="theme-panel flex h-full overflow-hidden border md:rounded-2xl">
        <Sidebar
          selectedRoom={selectedRoom}
          setSelectedRoom={setSelectedRoom}
        />

        <main className="theme-chat hidden min-w-0 flex-1 items-center justify-center p-6 md:flex">
          <div className="max-w-md text-center">
            <div className="theme-soft mx-auto grid h-16 w-16 place-items-center rounded-2xl text-2xl">
              <FiMessageCircle />
            </div>
            <h1 className="font-heading mt-5 text-2xl font-bold">
              Select a chat
            </h1>
            <p className="theme-muted mt-2 text-sm">
              Choose a private chat or room from the sidebar to start messaging.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
