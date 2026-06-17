import { useEffect, useRef, useState } from "react";
import {
  FiMic,
  FiMicOff,
  FiPhoneOff,
  FiVideo,
  FiVideoOff,
  FiUsers,
} from "react-icons/fi";
import toast from "react-hot-toast";
import socket from "../socket";
import { useAuth } from "../context/AuthContext";

const rtcConfig = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

const makeCallId = (roomId, userId) => `${roomId}-${userId}-${Date.now()}`;

function VideoTile({
  stream,
  name,
  muted = false,
  local = false,
  video = true,
}) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream || null;
    if (audioRef.current) audioRef.current.srcObject = stream || null;
  }, [stream]);

  return (
    <div className="call-tile relative overflow-hidden rounded-xl bg-slate-900">
      {video && stream ? (
        <video
          ref={videoRef}
          autoPlay
          muted={muted}
          playsInline
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="grid h-full min-h-36 place-items-center bg-slate-900">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-white/10 text-2xl font-bold">
            {(name || "U").charAt(0).toUpperCase()}
          </div>
        </div>
      )}
      {!video && stream && <audio ref={audioRef} autoPlay muted={muted} />}
      <div className="absolute bottom-2 left-2 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-medium text-white">
        {local ? "You" : name || "Participant"}
      </div>
    </div>
  );
}

export default function CallOverlay({
  mode,
  targetUser,
  room,
  startType,
  callContext = {},
  onClose,
}) {
  const { user } = useAuth();
  const [call, setCall] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [remoteUser, setRemoteUser] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [localStream, setLocalStream] = useState(null);

  const directPeerRef = useRef(null);
  const groupPeersRef = useRef(new Map());
  const pendingCandidatesRef = useRef(new Map());
  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteUserRef = useRef(targetUser);
  const callRef = useRef(null);
  const contextRef = useRef(callContext);
  const remoteStreamRef = useRef(null);
  const activeGroupRef = useRef(null);

  useEffect(() => {
    callRef.current = call;
  }, [call]);

  const getMedia = async (type) => {
    if (localStreamRef.current) return localStreamRef.current;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === "video",
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    return stream;
  };

  const addLocalTracks = (peer, stream) => {
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
  };

  const closePeer = (userId) => {
    const peer = groupPeersRef.current.get(userId);
    peer?.close();
    groupPeersRef.current.delete(userId);
    pendingCandidatesRef.current.delete(userId);
    setRemoteStreams((current) => {
      const next = { ...current };
      delete next[userId];
      return next;
    });
    setParticipants((current) =>
      current.filter((participant) => participant._id !== userId),
    );
  };

  const cleanup = (notify = false, status = "ended") => {
    const activeCall = callRef.current;
    const groupCall = activeGroupRef.current;
    const hasGroupParticipants = groupPeersRef.current.size > 0;
    const finalStatus =
      status === "ended" &&
      ((groupCall && !hasGroupParticipants) ||
        (!groupCall && activeCall?.status !== "connected"))
        ? "missed"
        : status;

    if (groupCall?.callId) {
      if (notify && status !== "declined") {
        socket.emit("group-call-end", {
          callId: groupCall.callId,
          status: finalStatus,
        });
      } else {
        socket.emit("group-call-leave", { callId: groupCall.callId });
      }
    } else if (notify && remoteUserRef.current?._id) {
      socket.emit("end-call", {
        userId: remoteUserRef.current._id,
        callType: activeCall?.type || incoming?.callType || startType,
        status: finalStatus,
        ...contextRef.current,
      });
    }

    directPeerRef.current?.close();
    groupPeersRef.current.forEach((peer) => peer.close());
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    directPeerRef.current = null;
    groupPeersRef.current = new Map();
    pendingCandidatesRef.current = new Map();
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    remoteUserRef.current = null;
    activeGroupRef.current = null;

    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;

    setCall(null);
    setIncoming(null);
    setRemoteUser(null);
    setParticipants([]);
    setRemoteStreams({});
    setLocalStream(null);
    setMuted(false);
    setCameraOff(false);
    onClose?.();
  };

  const addDirectCandidate = async (candidate) => {
    const peer = directPeerRef.current;
    if (!peer || !candidate) return;
    if (!peer.remoteDescription) {
      const queued = pendingCandidatesRef.current.get("direct") || [];
      pendingCandidatesRef.current.set("direct", [...queued, candidate]);
      return;
    }
    await peer.addIceCandidate(new RTCIceCandidate(candidate));
  };

  const flushDirectCandidates = async () => {
    const candidates = pendingCandidatesRef.current.get("direct") || [];
    pendingCandidatesRef.current.delete("direct");
    for (const candidate of candidates) {
      await addDirectCandidate(candidate);
    }
  };

  const createDirectPeer = (nextRemoteUser) => {
    remoteUserRef.current = nextRemoteUser;
    setRemoteUser(nextRemoteUser);

    const peer = new RTCPeerConnection(rtcConfig);
    peer.onconnectionstatechange = () => {
      console.log("Connection State:", peer.connectionState);
    };

    peer.oniceconnectionstatechange = () => {
      console.log("ICE State:", peer.iceConnectionState);
    };
    peer.onicecandidate = (event) => {
      if (event.candidate)
        socket.emit("ice-candidate", {
          userId: nextRemoteUser._id,
          candidate: event.candidate,
        });
    };
    peer.ontrack = (event) => {
      remoteStreamRef.current = event.streams[0];
      if (remoteAudioRef.current)
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      if (remoteVideoRef.current)
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
    };
    directPeerRef.current = peer;
    return peer;
  };

  const addParticipant = (participant) => {
    if (!participant?._id || participant._id === user?.user?._id) return;
    setParticipants((current) =>
      current.some((item) => item._id === participant._id)
        ? current
        : [...current, participant],
    );
  };

  const flushGroupCandidates = async (userId) => {
    const peer = groupPeersRef.current.get(userId);
    if (!peer?.remoteDescription) return;

    const queued = pendingCandidatesRef.current.get(userId) || [];
    pendingCandidatesRef.current.delete(userId);
    for (const candidate of queued) {
      await peer.addIceCandidate(new RTCIceCandidate(candidate));
    }
  };

  const addGroupCandidate = async (userId, candidate) => {
    const peer = groupPeersRef.current.get(userId);
    if (!peer || !candidate) {
      const queued = pendingCandidatesRef.current.get(userId) || [];
      pendingCandidatesRef.current.set(userId, [...queued, candidate]);
      return;
    }
    if (!peer.remoteDescription) {
      const queued = pendingCandidatesRef.current.get(userId) || [];
      pendingCandidatesRef.current.set(userId, [...queued, candidate]);
      return;
    }
    await peer.addIceCandidate(new RTCIceCandidate(candidate));
  };

  const createGroupPeer = async (participant, initiator = false) => {
    if (!participant?._id) return null;

    const existing = groupPeersRef.current.get(participant._id);
    if (existing) return existing;

    addParticipant(participant);
    const stream = await getMedia(
      activeGroupRef.current?.callType ||
        startType ||
        incoming?.callType ||
        "voice",
    );
    const peer = new RTCPeerConnection(rtcConfig);
    addLocalTracks(peer, stream);

    peer.onicecandidate = (event) => {
      if (!event.candidate) return;
      socket.emit("group-call-ice-candidate", {
        callId: activeGroupRef.current?.callId,
        toUserId: participant._id,
        candidate: event.candidate,
      });
    };
    peer.ontrack = (event) => {
      setRemoteStreams((current) => ({
        ...current,
        [participant._id]: event.streams[0],
      }));
    };
    peer.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(peer.connectionState)) {
        closePeer(participant._id);
      }
    };

    groupPeersRef.current.set(participant._id, peer);

    if (initiator) {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("group-call-offer", {
        callId: activeGroupRef.current?.callId,
        toUserId: participant._id,
        offer,
      });
    }

    return peer;
  };

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
  });

  useEffect(() => {
    const start = async () => {
      if (!startType) return;

      try {
        setIncoming(null);
        contextRef.current = callContext || {};

        if (mode === "group" && room?._id) {
          const callId = makeCallId(room._id, user?.user?._id || socket.id);
          activeGroupRef.current = {
            callId,
            roomId: room._id,
            callType: startType,
            roomName: room.roomName,
          };
          setCall({
            type: startType,
            status: "calling",
            mode: "group",
            roomName: room.roomName,
          });
          await getMedia(startType);
          socket.emit("group-call-start", {
            roomId: room._id,
            callId,
            callType: startType,
          });
          setCall({
            type: startType,
            status: "connected",
            mode: "group",
            roomName: room.roomName,
          });
          return;
        }

        if (!targetUser) return;
        setCall({ type: startType, status: "calling", mode: "direct" });
        const peer = createDirectPeer(targetUser);
        const stream = await getMedia(startType);
        addLocalTracks(peer, stream);
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit("call-user", {
          userId: targetUser._id,
          offer,
          callType: startType,
          ...contextRef.current,
        });
      } catch {
        toast.error(
          startType === "video"
            ? "Camera and microphone permission is required"
            : "Microphone permission is required",
        );
        cleanup();
      }
    };

    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, startType, targetUser?._id, room?._id]);

  useEffect(() => {
    const onIncoming = (payload) => {
      if (callRef.current || activeGroupRef.current) {
        socket.emit("end-call", { userId: payload?.from?._id });
        return;
      }
      setIncoming({ ...payload, mode: "direct" });
      remoteUserRef.current = payload?.from;
      setRemoteUser(payload?.from || null);
      contextRef.current = {
        conversationId: payload?.conversationId,
        roomId: payload?.roomId,
      };
    };

    const onIncomingGroup = (payload) => {
      if (callRef.current || activeGroupRef.current) return;
      setIncoming({ ...payload, mode: "group" });
      activeGroupRef.current = {
        callId: payload.callId,
        roomId: payload.roomId,
        callType: payload.callType,
        roomName: payload.roomName,
      };
    };

    const onAnswered = async ({ answer }) => {
      if (
        !directPeerRef.current ||
        directPeerRef.current.signalingState === "closed"
      )
        return;
      await directPeerRef.current.setRemoteDescription(
        new RTCSessionDescription(answer),
      );
      await flushDirectCandidates();
      setCall((current) =>
        current ? { ...current, status: "connected" } : current,
      );
    };

    const onCandidate = async ({ candidate }) => {
      try {
        await addDirectCandidate(candidate);
      } catch {
        /* peer may not be ready */
      }
    };

    const onExistingParticipants = async ({
      callId,
      participants: existingParticipants = [],
    }) => {
      if (activeGroupRef.current?.callId !== callId) return;
      existingParticipants.forEach(addParticipant);
    };

    const onGroupUserJoined = async ({ callId, user: participant }) => {
      if (activeGroupRef.current?.callId !== callId) return;
      try {
        await createGroupPeer(participant, true);
      } catch {
        toast.error("Could not connect to a participant");
      }
    };

    const onGroupOffer = async ({ callId, from, offer }) => {
      if (activeGroupRef.current?.callId !== callId) return;
      try {
        const peer = await createGroupPeer(from, false);
        await peer.setRemoteDescription(new RTCSessionDescription(offer));
        await flushGroupCandidates(from._id);
        const answerDescription = await peer.createAnswer();
        await peer.setLocalDescription(answerDescription);
        socket.emit("group-call-answer", {
          callId,
          toUserId: from._id,
          answer: answerDescription,
        });
      } catch {
        toast.error("Could not join participant stream");
      }
    };

    const onGroupAnswer = async ({ callId, from, answer }) => {
      if (activeGroupRef.current?.callId !== callId) return;
      const peer = groupPeersRef.current.get(from?._id);
      if (!peer || peer.signalingState === "closed") return;
      await peer.setRemoteDescription(new RTCSessionDescription(answer));
      await flushGroupCandidates(from._id);
    };

    const onGroupCandidate = async ({ callId, from, candidate }) => {
      if (activeGroupRef.current?.callId !== callId || !from?._id) return;
      try {
        await addGroupCandidate(from._id, candidate);
      } catch {
        /* peer may not be ready */
      }
    };

    const onGroupUserLeft = ({ callId, userId }) => {
      if (activeGroupRef.current?.callId !== callId) return;
      closePeer(userId);
    };

    const onGroupEnded = ({ callId }) => {
      if (activeGroupRef.current?.callId !== callId) return;
      cleanup(false);
    };

    const onEnded = () => cleanup(false);

    socket.on("incoming-call", onIncoming);
    socket.on("incoming-group-call", onIncomingGroup);
    socket.on("call-answered", onAnswered);
    socket.on("ice-candidate", onCandidate);
    socket.on("call-ended", onEnded);
    socket.on("group-call-existing-participants", onExistingParticipants);
    socket.on("group-call-user-joined", onGroupUserJoined);
    socket.on("group-call-offer", onGroupOffer);
    socket.on("group-call-answer", onGroupAnswer);
    socket.on("group-call-ice-candidate", onGroupCandidate);
    socket.on("group-call-user-left", onGroupUserLeft);
    socket.on("group-call-ended", onGroupEnded);

    return () => {
      socket.off("incoming-call", onIncoming);
      socket.off("incoming-group-call", onIncomingGroup);
      socket.off("call-answered", onAnswered);
      socket.off("ice-candidate", onCandidate);
      socket.off("call-ended", onEnded);
      socket.off("group-call-existing-participants", onExistingParticipants);
      socket.off("group-call-user-joined", onGroupUserJoined);
      socket.off("group-call-offer", onGroupOffer);
      socket.off("group-call-answer", onGroupAnswer);
      socket.off("group-call-ice-candidate", onGroupCandidate);
      socket.off("group-call-user-left", onGroupUserLeft);
      socket.off("group-call-ended", onGroupEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = async () => {
    try {
      if (incoming?.mode === "group") {
        activeGroupRef.current = {
          callId: incoming.callId,
          roomId: incoming.roomId,
          callType: incoming.callType,
          roomName: incoming.roomName,
        };
        await getMedia(incoming.callType);
        setCall({
          type: incoming.callType,
          status: "connected",
          mode: "group",
          roomName: incoming.roomName,
        });
        setIncoming(null);
        socket.emit("group-call-join", {
          roomId: incoming.roomId,
          callId: incoming.callId,
        });
        return;
      }

      const peer = createDirectPeer(incoming.from);
      const stream = await getMedia(incoming.callType);
      addLocalTracks(peer, stream);
      await peer.setRemoteDescription(
        new RTCSessionDescription(incoming.offer),
      );
      await flushDirectCandidates();
      const answerDescription = await peer.createAnswer();
      await peer.setLocalDescription(answerDescription);
      socket.emit("answer-call", {
        userId: incoming.from._id,
        answer: answerDescription,
        ...contextRef.current,
      });
      setCall({ type: incoming.callType, status: "connected", mode: "direct" });
      setIncoming(null);
    } catch {
      toast.error(
        "Could not answer call. Please check camera/microphone permission.",
      );
      cleanup();
    }
  };

  if (!call && !incoming) return null;

  const activeType = call?.type || incoming?.callType;
  const isGroup = call?.mode === "group" || incoming?.mode === "group";
  const activeUser = incoming?.from || remoteUser;
  const hasRemoteVideo = activeType === "video";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/94 p-3 text-white sm:p-5">
      <div className="w-full max-w-5xl text-center">
        <div className="mx-auto max-w-2xl">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
            {isGroup ? (
              <FiUsers />
            ) : activeType === "video" ? (
              <FiVideo />
            ) : (
              <FiMic />
            )}
            {incoming ? "Incoming call" : call?.status}
          </div>
          <h2 className="font-heading text-2xl font-bold">
            {isGroup
              ? call?.roomName || incoming?.roomName || "Group call"
              : activeUser?.name || "Call"}
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            {isGroup
              ? `${participants.length + 1} participant${participants.length ? "s" : ""}`
              : activeType === "video"
                ? "Video call"
                : "Voice call"}
          </p>
        </div>

        {isGroup ? (
          <div className="mx-auto mt-5 grid max-h-[62vh] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            <VideoTile
              stream={localStream}
              name={user?.user?.name}
              muted
              local
              video={hasRemoteVideo && !cameraOff}
            />
            {participants.map((participant) => (
              <VideoTile
                key={participant._id}
                stream={remoteStreams[participant._id]}
                name={participant.name}
                video={hasRemoteVideo}
              />
            ))}
          </div>
        ) : activeType === "video" ? (
          <div className="relative mx-auto mt-5 aspect-video max-w-3xl overflow-hidden rounded-xl bg-slate-900">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="h-full w-full object-cover"
            />
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-4 right-4 h-24 w-36 rounded-lg bg-slate-800 object-cover shadow-2xl sm:h-28 sm:w-44"
            />
          </div>
        ) : (
          <div className="mx-auto mt-6 grid h-36 w-36 place-items-center rounded-full bg-white/10 text-5xl font-bold">
            {(activeUser?.name || "C").charAt(0).toUpperCase()}
          </div>
        )}

        <audio ref={remoteAudioRef} autoPlay />

        <div className="mt-7 flex justify-center gap-3">
          {incoming ? (
            <>
              <button
                onClick={answer}
                className="rounded-full bg-emerald-500 px-6 py-3 font-semibold text-white hover:bg-emerald-400"
              >
                Answer
              </button>
              <button
                onClick={() => cleanup(true, "declined")}
                className="rounded-full bg-red-600 px-6 py-3 font-semibold text-white hover:bg-red-500"
              >
                Decline
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  localStreamRef.current?.getAudioTracks().forEach((track) => {
                    track.enabled = !next;
                  });
                }}
                className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-xl hover:bg-white/25"
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
              >
                {muted ? <FiMicOff /> : <FiMic />}
              </button>
              {activeType === "video" && (
                <button
                  onClick={() => {
                    const next = !cameraOff;
                    setCameraOff(next);
                    localStreamRef.current
                      ?.getVideoTracks()
                      .forEach((track) => {
                        track.enabled = !next;
                      });
                  }}
                  className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-xl hover:bg-white/25"
                  aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                >
                  {cameraOff ? <FiVideoOff /> : <FiVideo />}
                </button>
              )}
              <button
                onClick={() => cleanup(true, "ended")}
                className="grid h-12 w-12 place-items-center rounded-full bg-red-600 text-xl hover:bg-red-500"
                aria-label="End call"
              >
                <FiPhoneOff />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
