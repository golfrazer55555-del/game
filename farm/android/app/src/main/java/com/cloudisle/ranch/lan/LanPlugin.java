package com.cloudisle.ranch.lan;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * 같이하기(같은 Wi-Fi) 플러그인. 실제 일은 LanCore가 하고, 여기서는 웹(게임)과 이어 준다.
 * 이벤트: hostJoin {peer, addr} · hostMsg {peer, data} · hostLeave {peer}
 *        found {name, host, port, players, info} · clientMsg {data} · clientClose {reason}
 */
@CapacitorPlugin(
    name = "Lan",
    permissions = { @Permission(alias = "localNetwork", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }) }
)
public class LanPlugin extends Plugin implements LanCore.Listener {
    // 안드로이드 17(API 37)부터 같은 Wi-Fi의 다른 기기와 이야기하려면 '근처 기기' 권한이 필요하다
    private static final int LOCAL_NETWORK_SDK = 37;

    private LanCore core;
    private WifiManager.MulticastLock lock;

    @Override
    public void load() {
        core = new LanCore(this);
    }

    private boolean needPermission() {
        return Build.VERSION.SDK_INT >= LOCAL_NETWORK_SDK && getPermissionState("localNetwork") != PermissionState.GRANTED;
    }

    @PluginMethod
    public void ensurePermission(PluginCall call) {
        if (!needPermission()) {
            JSObject r = new JSObject();
            r.put("granted", true);
            call.resolve(r);
            return;
        }
        requestPermissionForAlias("localNetwork", call, "permissionDone");
    }

    @PermissionCallback
    private void permissionDone(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", !needPermission());
        call.resolve(r);
    }

    @PluginMethod
    public void startHost(PluginCall call) {
        try {
            int port = core.startHost(call.getString("name", ""), call.getString("info", ""));
            JSObject r = new JSObject();
            r.put("port", port);
            r.put("addresses", addresses());
            call.resolve(r);
        } catch (Exception e) {
            call.reject("방을 열지 못했어요: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setHostInfo(PluginCall call) {
        core.setHostInfo(call.getString("name"), call.getString("info"));
        call.resolve();
    }

    @PluginMethod
    public void stopHost(PluginCall call) {
        core.stopHost();
        call.resolve();
    }

    @PluginMethod
    public void hostSend(PluginCall call) {
        Integer peer = call.getInt("peer");
        String data = call.getString("data");
        if (peer != null && data != null) core.hostSend(peer, data);
        call.resolve();
    }

    @PluginMethod
    public void hostBroadcast(PluginCall call) {
        String data = call.getString("data");
        Integer except = call.getInt("except", 0);
        if (data != null) core.hostBroadcast(data, except == null ? 0 : except);
        call.resolve();
    }

    @PluginMethod
    public void kick(PluginCall call) {
        Integer peer = call.getInt("peer");
        if (peer != null) core.kick(peer);
        call.resolve();
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        try {
            acquireLock();
            core.startDiscovery();
            call.resolve();
        } catch (Exception e) {
            releaseLock();
            call.reject("방을 찾지 못했어요: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        core.stopDiscovery();
        releaseLock();
        call.resolve();
    }

    @PluginMethod
    public void connect(final PluginCall call) {
        final String host = call.getString("host");
        final int port = call.getInt("port", LanCore.TCP_PORT);
        if (host == null || host.isEmpty()) {
            call.reject("주소가 없어요");
            return;
        }
        // 접속은 시간이 걸릴 수 있어 따로 기다린다
        new Thread(() -> {
            try {
                core.connect(host.trim(), port, 6000);
                call.resolve();
            } catch (Exception e) {
                call.reject("접속하지 못했어요: " + e.getMessage());
            }
        }, "lan-connect").start();
    }

    @PluginMethod
    public void clientSend(PluginCall call) {
        String data = call.getString("data");
        if (data != null) core.clientSend(data);
        call.resolve();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        core.disconnect();
        call.resolve();
    }

    @PluginMethod
    public void localAddresses(PluginCall call) {
        JSObject r = new JSObject();
        r.put("addresses", addresses());
        call.resolve(r);
    }

    private JSArray addresses() {
        JSArray a = new JSArray();
        for (String s : LanCore.localAddresses()) a.put(s);
        return a;
    }

    // 몇몇 폰은 이것을 잡아야 Wi-Fi 방송(방 알림)을 받는다
    private void acquireLock() {
        try {
            if (lock == null) {
                WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm == null) return;
                lock = wm.createMulticastLock("cloudisle-lan");
                lock.setReferenceCounted(false);
            }
            if (!lock.isHeld()) lock.acquire();
        } catch (Exception ignored) {
            // 없어도 되는 폰이 많다
        }
    }

    private void releaseLock() {
        try {
            if (lock != null && lock.isHeld()) lock.release();
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void handleOnDestroy() {
        core.stopAll();
        releaseLock();
    }

    // ───── LanCore → 웹 ─────
    @Override
    public void onHostJoin(int peer, String addr) {
        JSObject o = new JSObject();
        o.put("peer", peer);
        o.put("addr", addr);
        notifyListeners("hostJoin", o);
    }

    @Override
    public void onHostMessage(int peer, String data) {
        JSObject o = new JSObject();
        o.put("peer", peer);
        o.put("data", data);
        notifyListeners("hostMsg", o);
    }

    @Override
    public void onHostLeave(int peer) {
        JSObject o = new JSObject();
        o.put("peer", peer);
        notifyListeners("hostLeave", o);
    }

    @Override
    public void onFound(String name, String host, int port, int players, String info) {
        JSObject o = new JSObject();
        o.put("name", name);
        o.put("host", host);
        o.put("port", port);
        o.put("players", players);
        o.put("info", info);
        notifyListeners("found", o);
    }

    @Override
    public void onClientMessage(String data) {
        JSObject o = new JSObject();
        o.put("data", data);
        notifyListeners("clientMsg", o);
    }

    @Override
    public void onClientClose(String reason) {
        JSObject o = new JSObject();
        o.put("reason", reason);
        notifyListeners("clientClose", o);
    }
}
