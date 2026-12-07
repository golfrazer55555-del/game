package com.cloudisle.ranch.lan;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 같은 Wi-Fi 안에서만 쓰는 작은 게임 서버 / 접속 / 방 찾기. 안드로이드에 기대지 않는 순수 자바라서
 * 컴퓨터에서도 시험할 수 있다. (LanPlugin이 이것을 앱에 이어 준다.)
 *
 * - 방장: TCP 서버를 열고, 1초마다 UDP 방송으로 "여기 방이 있어요"를 알린다.
 * - 참가자: UDP 방송을 듣고 방 목록을 만들고, 고른 방에 TCP로 접속한다.
 * - 메시지: 4바이트 길이(빅 엔디언) + UTF-8 글자. 내용(JSON)은 게임이 정한다.
 */
public class LanCore {
    public interface Listener {
        void onHostJoin(int peer, String addr);
        void onHostMessage(int peer, String data);
        void onHostLeave(int peer);
        void onFound(String name, String host, int port, int players, String info);
        void onClientMessage(String data);
        void onClientClose(String reason);
    }

    public static final int TCP_PORT = 47615;
    public static final int UDP_PORT = 47616;
    static final String MAGIC = "CLOUDISLE1";
    static final int MAX_FRAME = 32 * 1024 * 1024;

    private final Listener listener;

    // ───── 방장 ─────
    private volatile ServerSocket server;
    private volatile DatagramSocket beacon;
    private final Map<Integer, Peer> peers = new ConcurrentHashMap<>();
    private final AtomicInteger nextPeer = new AtomicInteger(1);
    private volatile String hostName = "";
    private volatile String hostInfo = "";
    private volatile int hostPort = 0;
    private volatile int beaconPort = UDP_PORT;

    // ───── 참가자 ─────
    private volatile Peer client;
    private volatile DatagramSocket listen;

    public LanCore(Listener listener) { this.listener = listener; }

    /** 서버를 열고 실제 포트를 돌려준다. 기본 포트가 쓰이고 있으면 아무 빈 포트나 쓴다. */
    public synchronized int startHost(String name, String info) throws IOException { return startHost(name, info, TCP_PORT, UDP_PORT); }

    public synchronized int startHost(String name, String info, int port, int udpPort) throws IOException {
        stopHost();
        hostName = name == null ? "" : name;
        hostInfo = info == null ? "" : info;
        beaconPort = udpPort;
        ServerSocket ss = new ServerSocket();
        ss.setReuseAddress(true);
        try {
            ss.bind(new InetSocketAddress(port));
        } catch (IOException e) {
            ss.bind(new InetSocketAddress(0));
        }
        server = ss;
        hostPort = ss.getLocalPort();
        final ServerSocket accepting = ss;
        Thread t = new Thread(() -> acceptLoop(accepting), "lan-accept");
        t.setDaemon(true);
        t.start();
        DatagramSocket ds = new DatagramSocket();
        ds.setBroadcast(true);
        beacon = ds;
        Thread b = new Thread(() -> beaconLoop(ds), "lan-beacon");
        b.setDaemon(true);
        b.start();
        return hostPort;
    }

    /** 방 목록에 보일 이름과 덧붙일 정보(인원 등)를 바꾼다 */
    public void setHostInfo(String name, String info) {
        if (name != null) hostName = name;
        if (info != null) hostInfo = info;
    }

    public synchronized void stopHost() {
        ServerSocket ss = server;
        server = null;
        if (ss != null) try { ss.close(); } catch (IOException ignored) { }
        DatagramSocket ds = beacon;
        beacon = null;
        if (ds != null) ds.close();
        for (Peer p : new ArrayList<>(peers.values())) p.close("host-stop", false);
        peers.clear();
    }

    public boolean isHosting() { return server != null; }

    public void hostSend(int peer, String data) {
        Peer p = peers.get(peer);
        if (p != null) p.send(data);
    }

    /** except가 0보다 크면 그 참가자에게는 보내지 않는다 */
    public void hostBroadcast(String data, int except) {
        byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
        for (Peer p : peers.values()) if (p.id != except) p.sendBytes(bytes);
    }

    public void kick(int peer) {
        Peer p = peers.remove(peer);
        if (p != null) p.close("kick", true);
    }

    private void acceptLoop(ServerSocket ss) {
        while (!ss.isClosed()) {
            try {
                Socket s = ss.accept();
                s.setTcpNoDelay(true);
                s.setKeepAlive(true);
                int id = nextPeer.getAndIncrement();
                Peer p = new Peer(id, s, true);
                peers.put(id, p);
                listener.onHostJoin(id, s.getInetAddress().getHostAddress());
                p.start();
            } catch (IOException e) {
                if (ss.isClosed()) break;
            }
        }
    }

    private void beaconLoop(DatagramSocket ds) {
        while (beacon == ds && !ds.isClosed()) {
            byte[] msg = (MAGIC + "\n" + hostPort + "\n" + peers.size() + "\n" + hostName + "\n" + hostInfo).getBytes(StandardCharsets.UTF_8);
            for (InetAddress a : broadcastAddresses()) {
                try { ds.send(new DatagramPacket(msg, msg.length, a, beaconPort)); } catch (IOException ignored) { }
            }
            try { Thread.sleep(1000); } catch (InterruptedException e) { break; }
        }
    }

    // ───── 방 찾기 ─────
    public synchronized void startDiscovery() throws IOException { startDiscovery(UDP_PORT); }

    public synchronized void startDiscovery(int udpPort) throws IOException {
        stopDiscovery();
        DatagramSocket ds = new DatagramSocket(null);
        ds.setReuseAddress(true);
        ds.setBroadcast(true);
        ds.setSoTimeout(1000);
        ds.bind(new InetSocketAddress(udpPort));
        listen = ds;
        Thread t = new Thread(() -> listenLoop(ds), "lan-discover");
        t.setDaemon(true);
        t.start();
    }

    public synchronized void stopDiscovery() {
        DatagramSocket ds = listen;
        listen = null;
        if (ds != null) ds.close();
    }

    private void listenLoop(DatagramSocket ds) {
        byte[] buf = new byte[2048];
        while (listen == ds && !ds.isClosed()) {
            try {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                ds.receive(p);
                String s = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                String[] f = s.split("\n", 5);
                if (f.length < 4 || !MAGIC.equals(f[0])) continue;
                int port = Integer.parseInt(f[1].trim());
                int players = Integer.parseInt(f[2].trim());
                listener.onFound(f[3], p.getAddress().getHostAddress(), port, players, f.length > 4 ? f[4] : "");
            } catch (SocketTimeoutException e) {
                // 다시 듣는다
            } catch (NumberFormatException e) {
                // 모르는 방송은 넘긴다
            } catch (IOException e) {
                if (ds.isClosed()) break;
            }
        }
    }

    // ───── 참가자 접속 ─────
    public void connect(String host, int port, int timeoutMs) throws IOException {
        disconnect();
        Socket s = new Socket();
        s.connect(new InetSocketAddress(host, port), timeoutMs);
        s.setTcpNoDelay(true);
        s.setKeepAlive(true);
        Peer p = new Peer(0, s, false);
        client = p;
        p.start();
    }

    public void clientSend(String data) {
        Peer p = client;
        if (p != null) p.send(data);
    }

    public void disconnect() {
        Peer p = client;
        client = null;
        if (p != null) p.close("leave", false);
    }

    public boolean isConnected() { return client != null; }

    public void stopAll() {
        stopDiscovery();
        disconnect();
        stopHost();
    }

    // ───── 내 주소 ─────
    /** 이 기기의 IPv4 주소 (Wi-Fi·핫스팟 등). 참가자가 직접 입력할 때 보여 준다 */
    public static List<String> localAddresses() {
        List<String> out = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) out.add(a.getHostAddress());
                }
            }
        } catch (IOException ignored) { }
        // 집 공유기 주소(192.168…)가 먼저 오게
        Collections.sort(out, (a, b) -> rank(a) - rank(b));
        return out;
    }

    private static int rank(String ip) {
        if (ip.startsWith("192.168.")) return 0;
        if (ip.startsWith("10.")) return 1;
        if (ip.startsWith("172.")) return 2;
        return 3;
    }

    static Set<InetAddress> broadcastAddresses() {
        Set<InetAddress> out = new LinkedHashSet<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    InetAddress b = ia.getBroadcast();
                    if (b != null) out.add(b);
                }
            }
        } catch (IOException ignored) { }
        try { out.add(InetAddress.getByName("255.255.255.255")); } catch (IOException ignored) { }
        return out;
    }

    // ───── 연결 하나 ─────
    private final class Peer {
        final int id;
        final Socket socket;
        final boolean hostSide;
        final ExecutorService writer = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "lan-write");
            t.setDaemon(true);
            return t;
        });
        DataOutputStream out;
        volatile boolean closed = false;

        Peer(int id, Socket socket, boolean hostSide) {
            this.id = id;
            this.socket = socket;
            this.hostSide = hostSide;
        }

        void start() throws IOException {
            out = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream(), 64 * 1024));
            Thread t = new Thread(this::readLoop, "lan-read-" + id);
            t.setDaemon(true);
            t.start();
        }

        void send(String data) { sendBytes(data.getBytes(StandardCharsets.UTF_8)); }

        void sendBytes(final byte[] bytes) {
            if (closed) return;
            try {
                writer.execute(() -> {
                    if (closed) return;
                    try {
                        out.writeInt(bytes.length);
                        out.write(bytes);
                        out.flush();
                    } catch (IOException e) {
                        close("write", true);
                    }
                });
            } catch (RuntimeException ignored) {
                // 이미 닫힌 뒤
            }
        }

        void readLoop() {
            String reason = "closed";
            try {
                DataInputStream in = new DataInputStream(new BufferedInputStream(socket.getInputStream(), 64 * 1024));
                while (!closed) {
                    int n = in.readInt();
                    if (n < 0 || n > MAX_FRAME) { reason = "bad-frame"; break; }
                    byte[] b = new byte[n];
                    in.readFully(b);
                    String s = new String(b, StandardCharsets.UTF_8);
                    if (hostSide) listener.onHostMessage(id, s);
                    else listener.onClientMessage(s);
                }
            } catch (IOException e) {
                reason = closed ? "closed" : "lost";
            }
            close(reason, true);
        }

        void close(String reason, boolean notify) {
            synchronized (this) {
                if (closed) return;
                closed = true;
            }
            try { socket.close(); } catch (IOException ignored) { }
            writer.shutdownNow();
            if (hostSide) {
                peers.remove(id);
                if (notify) listener.onHostLeave(id);
            } else {
                if (client == this) client = null;
                if (notify) listener.onClientClose(reason);
            }
        }
    }
}
