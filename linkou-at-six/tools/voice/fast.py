# 在只有處理器的電腦上，讓 VoxCPM2 一次同時唸好幾句：權重先排成 oneDNN 要的樣子，每句各佔一格，唸完一句就換下一句上場
import torch, torch.nn as nn, torch.nn.functional as F
class Packed(nn.Module):
    def __init__(s, l, batch):
        super().__init__(); s.w = torch.ops.mkldnn._reorder_linear_weight(l.weight.data.to(torch.bfloat16), batch); s.b = None if l.bias is None else l.bias.data.to(torch.bfloat16); s.weight = torch.empty(0, dtype=torch.bfloat16)
    def forward(s, x): return torch.ops.mkldnn._linear_pointwise(x.contiguous(), s.w, s.b, 'none', [], '')
def pack(mod, batch):
    for n, c in list(mod.named_children()):
        if type(c) is nn.Linear and c.weight.numel() > 60000 and c.weight.dtype == torch.bfloat16: setattr(mod, n, Packed(c, batch))
        else: pack(c, batch)
def rot(x): a, b = x.chunk(2, -1); return torch.cat((-b, a), -1)
class LM:  # 一個語言模型加上好幾格各自獨立的記憶
    def __init__(s, m, B, L): s.m, s.L = m, L; c = m.config; s.h, s.kh, s.d = c.num_attention_heads, c.num_key_value_heads, m.layers[0].self_attn.head_dim; s.K = torch.zeros(c.num_hidden_layers, B, s.kh, L, s.d, dtype=torch.bfloat16); s.V = torch.zeros_like(s.K)
    def run(s, x, pos, sl):  # x [b, t, c]，pos [b, t]，sl 是哪幾格
        b, t, _ = x.shape; n = int(pos.max()) + 1; mask = (torch.arange(n)[None, None] <= pos[:, :, None])[:, None]; rp = s.m.rope_emb; ix = sl[:, None].expand(b, t); one = len(sl) == s.K.shape[1]
        if rp is not None: cs, sn = rp.cos_cached[pos][:, None], rp.sin_cached[pos][:, None]
        for i, l in enumerate(s.m.layers):
            a = l.self_attn; h = l.input_layernorm(x); q = a.q_proj(h).view(b, t, s.h, s.d).transpose(1, 2); k = a.k_proj(h).view(b, t, s.kh, s.d).transpose(1, 2); v = a.v_proj(h).view(b, t, s.kh, s.d)
            if rp is not None: q, k = q.float(), k.float(); q = (q * cs + rot(q) * sn).bfloat16(); k = (k * cs + rot(k) * sn).bfloat16()
            s.K[i][ix, :, pos] = k.transpose(1, 2); s.V[i][ix, :, pos] = v; K, V = (s.K[i][:, :, :n], s.V[i][:, :, :n]) if one else (s.K[i][sl, :, :n], s.V[i][sl, :, :n])
            o = F.scaled_dot_product_attention(q, K.repeat_interleave(s.h // s.kh, 1), V.repeat_interleave(s.h // s.kh, 1), attn_mask=mask); x = x + a.o_proj(o.transpose(1, 2).reshape(b, t, s.h * s.d)); x = x + l.mlp(l.post_attention_layernorm(x))
        return s.m.norm(x)
class Batch:
    def __init__(s, M, B=8, L=420, steps=10, cfg=2.0): s.M, s.B, s.steps, s.cfg = M, B, steps, cfg; [pack(m, n) for m, n in ((M.base_lm, B), (M.residual_lm, B), (M.feat_decoder, 22 * B), (M.feat_encoder, 5 * B))]; s.base, s.res = LM(M.base_lm, B, L), LM(M.residual_lm, B, L)
    def fill(s, i, ref, text):  # 第 i 格：先聽參考聲音，再看要唸的字
        M = s.M; tk = torch.LongTensor(M.text_tokenizer(text) + [M.audio_start_token]); z = torch.zeros(0, dtype=torch.int32); rt, rf, tm, am = M._make_ref_prefix(ref['ref_audio_feat'], tk.device) if ref else (z, torch.zeros(0, M.patch_size, M.config.feat_dim), z, z); n = len(tk); sl = torch.tensor([i])
        tok = torch.cat([rt, tk])[None]; fe = torch.cat([rf, torch.zeros(n, M.patch_size, rf.shape[-1])])[None].bfloat16(); tm = torch.cat([tm, torch.ones(n, dtype=torch.int32)])[None, :, None].bfloat16(); am = torch.cat([am, torch.zeros(n, dtype=torch.int32)])[None, :, None].bfloat16()
        e = M.enc_to_lm_proj(M.feat_encoder(fe)); sc = M.config.lm_config.scale_emb if M.config.lm_config.use_mup else 1.0; x = tm * M.base_lm.embed_tokens(tok) * sc + am * e; pos = torch.arange(x.shape[1])[None]
        o = s.base.run(x, pos, sl); o = M.fsq_layer(o) * am + o * tm; q = s.res.run(M.fusion_concat_proj(torch.cat((o, am * e), -1)), pos, sl); return o[0, -1], q[0, -1], x.shape[1]
    @torch.inference_mode()
    def go(s, jobs, done):  # jobs：[(名字, 參考聲音, 要唸的字, 最長幾步)]；唸完一句就呼叫 done(名字, 聲音)
        M, B = s.M, s.B; jobs = list(jobs); D = M.config.feat_dim; lm = torch.zeros(B, M.config.lm_config.hidden_size, dtype=torch.bfloat16); rs = lm.clone(); cond = torch.zeros(B, M.patch_size, D, dtype=torch.bfloat16); at = torch.zeros(B, dtype=torch.long); cur = [None] * B; out = [[] for _ in range(B)]
        while True:
            for i in range(B):
                if cur[i] is None and jobs: cur[i] = jobs.pop(0); lm[i], rs[i], p = s.fill(i, cur[i][1], cur[i][2]); at[i] = p; cond[i] = 0; out[i] = []
            live = [i for i in range(B) if cur[i]]
            if not live: return
            sl = torch.tensor(live); mu = torch.cat((M.lm_to_dit_proj(lm[sl]), M.res_to_dit_proj(rs[sl])), -1); f = M.feat_decoder(mu=mu, patch_size=M.patch_size, cond=cond[sl].transpose(1, 2).contiguous(), n_timesteps=s.steps, cfg_value=s.cfg).transpose(1, 2); stop = M.stop_head(M.stop_actn(M.stop_proj(lm[sl]))).argmax(-1); fin = []
            for j, i in enumerate(live):
                out[i].append(f[j]); cond[i] = f[j]
                if (len(out[i]) > 3 and stop[j] == 1) or len(out[i]) >= cur[i][3]: fin.append(i)
            for i in fin: z = torch.stack(out[i]).reshape(1, -1, D).transpose(1, 2).float(); done(cur[i][0], M.audio_vae.decode(z).reshape(-1).numpy(), len(out[i]) >= cur[i][3]); cur[i] = None
            live2 = [(j, i) for j, i in enumerate(live) if cur[i]]
            if not live2: continue
            sl = torch.tensor([i for _, i in live2]); e = M.enc_to_lm_proj(M.feat_encoder(f[[j for j, _ in live2]][:, None]))[:, 0]; o = M.fsq_layer(s.base.run(e[:, None], at[sl][:, None], sl)[:, 0]); lm[sl] = o; rs[sl] = s.res.run(M.fusion_concat_proj(torch.cat((o, e), -1))[:, None], at[sl][:, None], sl)[:, 0]; at[sl] += 1
