import { createContext, useContext, useState } from "react";
import CallOverlay from "../components/CallOverlay";

const CallContext = createContext();

export function CallProvider({ children }) {
  const [outgoing, setOutgoing] = useState(null);

  return (
    <CallContext.Provider
      value={{
        startCall: (targetUser, type, context = {}) =>
          setOutgoing({ mode: "direct", targetUser, type, context }),
        startGroupCall: (room, type) =>
          setOutgoing({ mode: "group", room, type, context: { roomId: room?._id } }),
      }}
    >
      {children}
      <CallOverlay
        mode={outgoing?.mode}
        targetUser={outgoing?.targetUser}
        room={outgoing?.room}
        startType={outgoing?.type}
        callContext={outgoing?.context}
        onClose={() => setOutgoing(null)}
      />
    </CallContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useCall = () => useContext(CallContext);
