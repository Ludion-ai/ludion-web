"""設計の立体を白い照明で撮る。make-studio.mjs から Blender に渡す。"""
import bpy, sys, os
from mathutils import Vector, Matrix
from math import sin, cos, radians as rad

source, dest, slug, tag, res, spread, heading, pitch, tilt = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(source, slug+'.glb'),loglevel=1)
scene=bpy.context.scene
meshes=[m for m in scene.objects if m.type=='MESH']
def points():
    return [m.matrix_world @ Vector(p) for m in meshes for p in m.bound_box]
def middle(points):
    return (Vector(map(min,zip(*points)))+Vector(map(max,zip(*points))))/2
closed=points()
height=max(.014,max(p.z for p in closed)-min(p.z for p in closed))

# 分解図。基板と部品を一緒に持ち上げる。寸法、材質と各層の中の配置は触らない。
for mesh in meshes:
    rise={'board':.55,'part':.55,'lid':1.25,'keycap':1.7,'knob':1.7}.get(mesh.name.split(':')[0],0)
    mesh.matrix_world = Matrix.Translation((0,0,height*rise*float(spread))) @ mesh.matrix_world
bpy.context.view_layer.update()
center=middle(points())
# 平行投影。向きを決め、その向きで頂点から外周を測る。
bpy.ops.object.camera_add()
camera=scene.camera=bpy.context.object
camera.data.type='ORTHO'
camera.data.clip_start=.001
p,a,t=map(rad,map(float,(pitch,heading,tilt)))
eye=Vector((sin(a)*cos(p), -cos(a)*cos(p), sin(p)))
rotation=(-eye).to_track_quat('-Z','Y').to_matrix() @ Matrix.Rotation(t,3,'Z')
camera.rotation_euler=rotation.to_euler()
proj=[rotation.transposed() @ (m.matrix_world @ v.co - center) for m in meshes for v in m.data.vertices]
center+= rotation @ middle(proj)
camera.location=center + eye*.5
camera.data.ortho_scale=1.045*max(max(v[i] for v in proj)-min(v[i] for v in proj) for i in [0,1])
def light(x,y,z,u,v,watts,color=(1,1,1)):
    d=Vector((x,y,z))*.1
    bpy.ops.object.light_add(type='AREA',location=center+d)
    area=bpy.context.object
    area.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    area.data.shape='RECTANGLE'
    area.data.energy=watts*.01
    area.data.color=color
    area.data.size=u*.1
    area.data.size_y=v*.1
light(-1.3,-.4,1.4,1.9,.26,13)
light(1.2, 1,-.14,.2,1,92,(.79,.87,1))
light(-.55, 1.02, .345, 1.2,.08,36,(.96,.97,1))
light(.45,.35,1.8,.85,1.8,28,(.93,.96,1))
light(.2,-1.3,-.4,1.3,.3,2.9,(.82,.86,1))
# 箱の縁に光を当てる。
light(-1.1,.7,.15,.085,1.5,12,(.90,.94,1))
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.035,.037,.045)
scene.render.engine='CYCLES'
scene.render.film_transparent=True
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=int(res)
scene.cycles.samples=52
scene.cycles.use_denoising=True
scene.cycles.max_bounces=5
scene.cycles.transparent_max_bounces=8
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - High Contrast'
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=os.path.join(dest,tag+'.png')
bpy.ops.render.render(write_still=True)
