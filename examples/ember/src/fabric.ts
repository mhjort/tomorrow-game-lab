import * as T from 'three/webgpu'

const ramp=T.MathUtils.smoothstep

// The rigs share landmarks in a 1.84 m bind pose. Anchor at the belt,
// shoulder plates, knees and bracers. Sora and Aya wear long sleeves, given as
// the distance from the spine to the cuff. Zero leaves the arms bare.
function looseness(p:T.Vector3,cuff:number){
  const x=Math.abs(p.x)/1.84,y=p.y/1.84
  if(x>.146&&y>.65){
    return cuff?.46*ramp(x,.164,.215)*(1-ramp(x,cuff-.052,cuff)):0
  }
  if(y>.58)return .32*ramp(y,.596,.67)*(1-ramp(y,.69,.767))*(1-ramp(x,.083,.12))
  if(y<.393)return .46*ramp(y,.27,.325)*(1-ramp(y,.356,.393))
  return ramp(y,.393,.422)*(1-ramp(y,.428,.56))
}

function particle(rest:T.Vector3,index:number,free:number){
  return {
    rest,free,indices:[index],target:new T.Vector3(),position:new T.Vector3(),
    last:new T.Vector3(),matrix:new T.Matrix4(),normal:new T.Vector3(),out:new T.Vector3()
  }
}
type Particle=ReturnType<typeof particle>

// Use the textured surface itself as the cloth. UV seams share one particle.
// Each edge follows the posed length so a folded knee doesn't pull the belt.
export function garment(mesh:T.SkinnedMesh,cuff:number){
  const geo=mesh.geometry
  const source=geo.getAttribute('position'),normals=geo.getAttribute('normal')
  // Meshopt stores signed normalized positions. Cloth offsets can cross ±1
  // and wrap to the opposite end of the model on an integer write.
  if(source.normalized){
    const floats=new T.Float32BufferAttribute(new Float32Array(source.count*3),3)
    for(let i=0;i<source.count;i++)floats.setXYZ(i,source.getX(i),source.getY(i),source.getZ(i))
    geo.setAttribute('position',floats)
  }
  const positions=geo.getAttribute('position')
  // At rig setup the bones are still in their bind pose. Recover the model
  // coordinates used by the clothing masks, including any decode transform.
  const bind=mesh.skeleton.bones[0]!.matrixWorld.clone()
    .multiply(mesh.skeleton.boneInverses[0]!).multiply(mesh.bindMatrix)
  const anatomical=new T.Vector3()
  const ids=geo.getAttribute('skinIndex'),weights=geo.getAttribute('skinWeight')
  const bones=mesh.skeleton.bones.map(()=>new T.Matrix4())
  const unique=new Map<string,Particle>()
  const all:Particle[]=[]
  for(let i=0;i<positions.count;i++){
    const p=new T.Vector3().fromBufferAttribute(positions,i)
    const key=p.toArray().map(x=>Math.round(x*1e5)).join('/')
    let node=unique.get(key)
    if(node)node.indices.push(i)
    else{
      node=particle(p,i,looseness(anatomical.copy(p).applyMatrix4(bind),cuff))
      unique.set(key,node)
    }
    node.normal.add(new T.Vector3().fromBufferAttribute(normals,i))
    all.push(node)
  }
  const active=new Set<Particle>()
  const edges:{a:Particle,b:Particle,length:number}[]=[]
  const index=geo.getIndex()!
  const seen=new Set<number>()
  for(let i=0;i<index.count;i+=3){
    for(let n=0;n<3;n++){
      const a=all[index.getX(i+n)]!,b=all[index.getX(i+(n+1)%3)]!
      if(a===b||!(a.free+b.free))continue
      const u=a.indices[0]!,v=b.indices[0]!
      const key=Math.min(u,v)*positions.count+Math.max(u,v)
      if(seen.has(key))continue
      seen.add(key)
      active.add(a);active.add(b)
      edges.push({a,b,length:0})
    }
  }
  const nodes=[...active]
  const delta=new T.Vector3(),saved=new T.Vector3()
  const transform=new T.Matrix4()
  let initialized=false
  return (time:number,reset:boolean,floor=false)=>{
    for(const [i,bone] of mesh.skeleton.bones.entries()){
      bones[i]!.multiplyMatrices(bone.matrixWorld,mesh.skeleton.boneInverses[i]!).multiply(mesh.bindMatrix)
    }
    for(const p of nodes){
      const i=p.indices[0]!
      const mat=p.matrix
      mat.elements.fill(0)
      for(let j=0;j<4;j++){
        const w=weights.getComponent(i,j)
        if(!w)continue
        const src=bones[ids.getComponent(i,j)]!.elements
        for(let l=0;l<16;l++)mat.elements[l]=mat.elements[l]!+src[l]!*w
      }
      p.target.copy(p.rest).applyMatrix4(mat)
      p.out.copy(p.normal).transformDirection(mat)
      if(!initialized||reset||!p.free){
        p.last.copy(p.target);p.position.copy(p.target)
        continue
      }
      saved.copy(p.position)
      delta.subVectors(p.position,p.last).multiplyScalar(.82)
      p.position.add(delta)
      p.last.copy(saved)
      p.position.y-=.36*p.free
      p.position.x+=.38*p.free*Math.sin(time*.095+p.rest.y*28+p.rest.x*7)
      p.position.lerp(p.target,.59-.46*p.free)
    }
    for(const edge of edges)edge.length=edge.a.target.distanceTo(edge.b.target)
    for(let iteration=0;iteration<3;iteration++){
      for(const {a,b,length} of edges){
        delta.subVectors(b.position,a.position)
        const dist=delta.length()
        if(dist<.0001)continue
        const adjust=.56*(dist-length)/(dist*(a.free+b.free))
        a.position.addScaledVector(delta,a.free*adjust)
        b.position.addScaledVector(delta,-b.free*adjust)
      }
      for(const p of nodes){
        if(!p.free)continue
        // The animated skin bounds inward travel. Limit stretch at fast impacts.
        delta.subVectors(p.position,p.target)
        const inset=delta.dot(p.out)
        if(inset<-.45)delta.addScaledVector(p.out,-.45-inset)
        delta.clampLength(0,10*p.free)
        p.position.copy(p.target).add(delta)
        if(floor)p.position.y=Math.max(p.position.y,Math.min(1,p.target.y))
      }
    }
    for(const p of nodes){
      if(!p.free)continue
      // Convert to bind space because the GPU still applies the skin once.
      transform.copy(p.matrix).invert()
      delta.copy(p.position).applyMatrix4(transform).sub(p.rest).clampLength(0,.055*p.free).add(p.rest)
      for(const i of p.indices)positions.setXYZ(i,delta.x,delta.y,delta.z)
    }
    positions.needsUpdate=true
    initialized=true
  }
}

// A free panel on each hip gives the split coat its own silhouette. The belt
// pins the first row. Warp, weft and diagonal links resist stretch and shear.
export function coatPanel(root:T.Group,side:number,ren:boolean){
  const cols=10,rows=14,width=39,length=61
  const geo=new T.PlaneGeometry(width,length,cols,rows)
  const attr=geo.getAttribute('position')
  const color=new T.Color(ren?'#493635':'#363242')
  const piping=new T.Color(ren?'#996137':'#457586')
  const colors:number[]=[]
  const nodes=Array.from({length:attr.count},(_,i)=>{
    const u=i%(cols+1)/cols,v=Math.floor(i/(cols+1))/rows
    const thread=u===0||u===1||v===1
    colors.push(...(thread?piping:color).clone().multiplyScalar(.82+.16*Math.cos(u*11)).toArray())
    return {u,v,p:new T.Vector3(),last:new T.Vector3(),rest:new T.Vector3()}
  })
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const cloth=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86}))
  root.add(cloth)
  cloth.frustumCulled=false;cloth.castShadow=true;cloth.receiveShadow=true
  const links:{a:typeof nodes[number],b:typeof nodes[number],span:number}[]=[]
  for(let i=0;i<nodes.length;i++){
    const a=nodes[i]!
    for(const [du,dv] of [[1,0],[0,1],[1,1],[-1,1],[0,2],[2,0]] as const){
      const b=nodes[i+du+dv*(cols+1)]
      if(!b||Math.abs(b.u-a.u-du/cols)>.001)continue
      links.push({a,b,span:Math.hypot(width*du/cols,length*dv/rows)})
    }
  }
  let previousX=0
  const diff=new T.Vector3(),old=new T.Vector3()
  return (x:number,hip:number,lunge:number,twist:number,swing:number,time:number,reset:boolean,pitch=0)=>{
    const tip=Math.cos(pitch),swingOut=Math.sin(pitch)
    const dx=T.MathUtils.clamp(x-previousX,-12,12)
    previousX=x
    for(const n of nodes){
      const {u,v,p,last,rest}=n
      const phase=u*Math.PI
      const back=lunge-4+side*twist*12
      const flare=.36+swing*.31
      rest.set(back+(u-.5)*width*(.72+.35*v)-v*length*Math.sin(flare),
        hip+21-v*length*Math.cos(flare)-v*(4*Math.sin(phase)+5*u),
        side*(23+10*Math.sin(phase*.7)+19*Math.min(1,3*v)+3*Math.sin(phase*4+v)))
      if(pitch){
        // Follow the pelvis down. The free edge comes to rest on the boards.
        const forward=rest.x-lunge,height=rest.y-hip
        rest.x=lunge+height*swingOut+forward*tip
        rest.y=Math.max(2+4*v,hip+height*tip-forward*swingOut)
      }
      if(reset||v===0){
        p.copy(rest);last.copy(rest)
        continue
      }
      old.copy(p)
      diff.subVectors(p,last).multiplyScalar(.89)
      p.add(diff);p.x-=dx*.17+.39
      p.y-=.53
      p.z+=.23*Math.sin(time*.12-v*5+u+side)
      p.lerp(rest,.13-.095*v)
      last.copy(old)
    }
    for(let i=0;i<5;i++){
      for(const {a,b,span} of links){
        diff.subVectors(b.p,a.p)
        const distance=diff.length()
        if(distance<.001)continue
        const strength=a.v===0?.85:.43
        diff.multiplyScalar((distance-span)*strength/distance)
        if(a.v)a.p.add(diff)
        if(b.v)b.p.sub(diff)
      }
      for(const n of nodes){
        if(!n.v)continue
        // Keep the lining outside the hip and bound travel during knockback.
        n.p.z=side*Math.max(side*n.p.z,side*n.rest.z-1)
        diff.subVectors(n.p,n.rest).clampLength(0,23*n.v)
        n.p.copy(n.rest).add(diff)
        if(pitch)n.p.y=Math.max(n.p.y,2)
      }
    }
    nodes.forEach(({p},i)=>attr.setXYZ(i,p.x,p.y,p.z))
    attr.needsUpdate=true
    geo.computeVertexNormals()
  }
}
