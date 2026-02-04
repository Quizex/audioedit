import React, { useState, useRef, useEffect } from 'react';

function App() {
  const [tracks, setTracks] = useState([]);
  const [currentTrackId, setCurrentTrackId] = useState(null);
  const [selectedClip, setSelectedClip] = useState(null);
  const [copiedClip, setCopiedClip] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [maxAudioLength, setMaxAudioLength] = useState(20); // 默认20秒
  // 添加音频文件管理，使用唯一ID区分不同音频文件
  const [audioFiles, setAudioFiles] = useState({}); // 存储音频文件信息，格式: { audioId: { url, name } }
  const containerRef = useRef(null);
  const timelineRef = useRef(null);
  const audioContextRef = useRef(null);
  const sourceNodesRef = useRef({});
  const gainNodesRef = useRef({});
  const playheadRef = useRef(null);
  const audioElementsRef = useRef({});
  const animationFrameRef = useRef(null);
  const isPlayingRef = useRef(isPlaying);
  
  // 同步isPlaying状态到ref
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // 保存状态到历史记录
  const saveHistory = () => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(JSON.stringify(tracks));
    
    // 限制历史记录的最大长度为50条，避免内存泄漏
    const MAX_HISTORY_LENGTH = 50;
    if (newHistory.length > MAX_HISTORY_LENGTH) {
      newHistory.shift(); // 移除最旧的历史记录
    }
    
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };
  
  // 监听tracks变化，自动更新最大音频长度
  // 这样可以确保maxAudioLength始终与最新的tracks数据匹配
  useEffect(() => {
    // 更新最大音频长度，确保音频末尾能完全显示
    // 计算所有片段的结束时间
    const allEndTimes = tracks.flatMap(track => 
      track.clips.map(clip => clip.offset + clip.endTime - clip.startTime)
    );
    // 找到最大结束时间，确保不小于20秒
    // 不进行向上取整，保留实际的最大结束时间
    const newMaxLength = Math.max(...allEndTimes, 20);
    setMaxAudioLength(newMaxLength);
  }, [tracks]);

  // 撤销
  const undo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setTracks(JSON.parse(history[newIndex]));
    }
  };

  // 重做
  const redo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setTracks(JSON.parse(history[newIndex]));
    }
  };

  // 添加新轨道
  const addTrack = () => {
    const newTrack = {
      id: Date.now(),
      clips: [],
      name: `轨道 ${tracks.length + 1}`
    };
    const newTracks = [...tracks, newTrack];
    setTracks(newTracks);
    setCurrentTrackId(newTrack.id);
    saveHistory();
  };

  // 导入音频文件
  const importAudio = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const audioUrl = event.target.result;
        // 如果没有轨道，自动创建一个
        let trackId = currentTrackId;
        let newTracks = [...tracks];
        
        if (!trackId) {
          const newTrack = {
            id: Date.now(),
            clips: [],
            name: `轨道 ${tracks.length + 1}`
          };
          newTracks.push(newTrack);
          trackId = newTrack.id;
          setCurrentTrackId(trackId);
        }
        
        // 生成唯一音频ID
        const audioId = `audio_${Date.now()}`;
        
        // 添加音频文件到管理列表
        setAudioFiles(prev => ({
          ...prev,
          [audioId]: {
            url: audioUrl,
            name: file.name // 使用原始文件名
          }
        }));
        
        // 获取音频时长
        const audio = new Audio(audioUrl);
        audio.onloadedmetadata = () => {
          const duration = audio.duration;
          
          const newClip = {
            id: Date.now(),
            trackId: trackId,
            audioId: audioId, // 使用音频ID代替直接存储URL
            url: audioUrl, // 保留URL以便播放，后续可以考虑只使用audioId
            startTime: 0,
            endTime: duration,
            offset: 0,
            originalOffset: 0, // 添加原始偏移量属性，记录片段原始导入时的偏移量
            isMuted: false
          };
          
          const updatedTracks = newTracks.map(track => {
            if (track.id === trackId) {
              return {
                ...track,
                clips: [...track.clips, newClip]
              };
            }
            return track;
          });
          
          // 立即更新轨道数据
          setTracks(updatedTracks);
          saveHistory();
        };
      };
      reader.readAsDataURL(file);
    }
  };

  // 选择片段
  const selectClip = (clipId) => {
    setSelectedClip(clipId);
  };

  // 复制片段
  const copyClip = () => {
    if (selectedClip) {
      const clip = tracks.flatMap(track => track.clips).find(clip => clip.id === selectedClip);
      if (clip) {
        // 打印复制时的切片时长日志
        console.log('=== 复制操作日志 ===');
        console.log('被复制的片段:');
        console.log('片段ID:', clip.id);
        console.log('片段时长:', `${(clip.endTime - clip.startTime).toFixed(2)}s`);
        console.log('片段偏移:', `${(clip.originalOffset || 0).toFixed(2)}s`);
        // 使用音频ID来区分不同的音频文件
        const audioInfo = clip.audioId ? `audio_${clip.audioId.split('_')[1]}` : 'unknown';
        console.log('所属音频:', audioInfo);
        console.log('片段是否被合并:', clip.mergedFrom ? '是' : '否');
        
        if (clip.mergedFrom && clip.mergedFrom.length > 1) {
          console.log('包含的原始片段:');
          clip.mergedFrom.forEach((originalClip, index) => {
            const originalAudioInfo = originalClip.audioId ? `audio_${originalClip.audioId.split('_')[1]}` : 'unknown';
            console.log(`  原始片段${index + 1}:`, {
              id: originalClip.id,
              时长: `${(originalClip.endTime - originalClip.startTime).toFixed(2)}s`,
              偏移: `${originalClip.originalOffset.toFixed(2)}s`,
              所属音频: originalAudioInfo
            });
          });
        }
        console.log('==================');
        
        // 深拷贝整个片段，包括mergedFrom数组
        setCopiedClip(JSON.parse(JSON.stringify(clip)));
      }
    }
  };

  // 粘贴片段
  const pasteClip = () => {
    if (copiedClip && currentTrackId) {
      // 深拷贝复制的片段
      const copiedClipDeep = JSON.parse(JSON.stringify(copiedClip));
      
      // 创建新的片段，确保mergedFrom数组正确复制
      const newClip = {
        ...copiedClipDeep,
        id: Date.now(),
        trackId: currentTrackId,
        offset: currentTime // 粘贴到当前进度条位置
      };
      
      const newTracks = tracks.map(track => {
        if (track.id === currentTrackId) {
          return {
            ...track,
            clips: [...track.clips, newClip]
          };
        }
        return track;
      });
      
      // 打印粘贴后的切片时长日志
      console.log('=== 粘贴操作日志 ===');
      console.log('粘贴的片段信息:');
      console.log('新片段ID:', newClip.id);
      console.log('新片段时长:', `${(newClip.endTime - newClip.startTime).toFixed(2)}s`);
      console.log('新片段偏移:', `${newClip.offset.toFixed(2)}s`); // 这里显示的是当前时间轴位置，不是原始偏移量
      console.log('新片段轨道:', currentTrackId);
      // 使用音频ID来区分不同的音频文件
      const audioInfo = newClip.audioId ? `audio_${newClip.audioId.split('_')[1]}` : 'unknown';
      console.log('所属音频:', audioInfo);
      console.log('新片段是否包含合并内容:', newClip.mergedFrom ? '是' : '否');
      
      if (newClip.mergedFrom && newClip.mergedFrom.length > 1) {
        console.log('粘贴的合并片段包含:', newClip.mergedFrom.length, '个原始片段');
        newClip.mergedFrom.forEach((originalClip, index) => {
          const originalAudioInfo = originalClip.audioId ? `audio_${originalClip.audioId.split('_')[1]}` : 'unknown';
          console.log(`  原始片段${index + 1}:`, {
            id: originalClip.id,
            时长: `${(originalClip.endTime - originalClip.startTime).toFixed(2)}s`,
            偏移: `${(originalClip.originalOffset || 0).toFixed(2)}s`,
            所属音频: originalAudioInfo
          });
        });
      }
      console.log('==================');
      
      // 立即更新轨道数据
      setTracks(newTracks);
      saveHistory();
    }
  };

  // 删除片段
  const deleteClip = () => {
    if (selectedClip) {
      const newTracks = tracks.map(track => ({
        ...track,
        clips: track.clips.filter(clip => clip.id !== selectedClip)
      }));
      
      // 立即更新轨道数据
      setTracks(newTracks);
      setSelectedClip(null);
      saveHistory();
    }
  };

  // 静音/取消静音片段
  const toggleMute = () => {
    if (selectedClip) {
      const newTracks = tracks.map(track => ({
        ...track,
        clips: track.clips.map(clip => {
          if (clip.id === selectedClip) {
            return {
              ...clip,
              isMuted: !clip.isMuted
            };
          }
          return clip;
        })
      }));
      setTracks(newTracks);
      saveHistory();
    }
  };

  // 拆分片段
  const splitClip = () => {
    if (selectedClip) {
      const clip = tracks.flatMap(track => track.clips).find(clip => clip.id === selectedClip);
      if (clip) {
        // 计算片段在时间轴上的起始和结束位置
        const clipStartTimeOnTimeline = clip.offset;
        const clipEndTimeOnTimeline = clip.offset + (clip.endTime - clip.startTime);
        
        // 检查进度条位置是否在当前片段范围内
        if (currentTime >= clipStartTimeOnTimeline && currentTime <= clipEndTimeOnTimeline) {
          // 使用进度条位置作为拆分点
          // 计算片段内部的拆分时间
          const splitTime = clip.startTime + (currentTime - clipStartTimeOnTimeline);
          
          let firstClip, secondClip;
          
          // 检查是否为合并片段
          if (clip.mergedFrom && clip.mergedFrom.length > 1) {
            // 处理合并片段
            
            // 计算拆分点在整个合并片段中的相对位置
            const splitPointInMerged = currentTime - clipStartTimeOnTimeline;
            
            // 遍历mergedFrom数组，找到拆分点所在的原始片段
            let accumulatedDuration = 0;
            let splitIndex = -1;
            let splitPointInOriginal = 0;
            
            for (let i = 0; i < clip.mergedFrom.length; i++) {
              const originalClip = clip.mergedFrom[i];
              const originalDuration = originalClip.endTime - originalClip.startTime;
              
              if (accumulatedDuration + originalDuration > splitPointInMerged) {
                splitIndex = i;
                splitPointInOriginal = splitPointInMerged - accumulatedDuration;
                break;
              }
              accumulatedDuration += originalDuration;
            }
            
            if (splitIndex !== -1) {
              // 生成第一个新合并片段：包含拆分点之前的所有完整原始片段，以及当前原始片段的前半部分
              const firstMergedFrom = [];
              
              // 1. 添加拆分点之前的所有完整原始片段
              for (let i = 0; i < splitIndex; i++) {
                firstMergedFrom.push(JSON.parse(JSON.stringify(clip.mergedFrom[i])));
              }
              
              // 2. 添加当前原始片段的前半部分
              const currentOriginalClip = JSON.parse(JSON.stringify(clip.mergedFrom[splitIndex]));
              const originalSplitTime = currentOriginalClip.startTime + splitPointInOriginal;
              firstMergedFrom.push({
                ...currentOriginalClip,
                endTime: originalSplitTime
              });
              
              // 生成第一个新合并片段
            const firstClipDuration = splitPointInMerged;
            firstClip = {
              ...clip,
              endTime: clip.startTime + firstClipDuration,
              originalOffset: clip.originalOffset || 0
            };
            
            // 确保第一个新片段有自己的mergedFrom数组
            if (firstClipDuration > 0) {
              firstClip.mergedFrom = firstMergedFrom;
            }
            
            // 生成第二个新合并片段：包含当前原始片段的后半部分，以及拆分点之后的所有完整原始片段
            const secondMergedFrom = [];
            
            // 1. 添加当前原始片段的后半部分
            secondMergedFrom.push({
              ...JSON.parse(JSON.stringify(clip.mergedFrom[splitIndex])),
              startTime: originalSplitTime,
              originalOffset: clip.mergedFrom[splitIndex].originalOffset || 0
            });
            
            // 2. 添加拆分点之后的所有完整原始片段
            for (let i = splitIndex + 1; i < clip.mergedFrom.length; i++) {
              secondMergedFrom.push({
                ...JSON.parse(JSON.stringify(clip.mergedFrom[i])),
                originalOffset: clip.mergedFrom[i].originalOffset || 0
              });
            }
            
            // 生成第二个新合并片段
            const secondClipDuration = (clip.endTime - clip.startTime) - splitPointInMerged;
            const secondClipOffset = clip.offset + splitPointInMerged;
            secondClip = {
              ...clip,
              id: Date.now(),
              startTime: clip.startTime + splitPointInMerged,
              endTime: clip.endTime,
              offset: secondClipOffset,
              mergedFrom: secondMergedFrom,
              originalOffset: clip.originalOffset || 0
            };
            } else {
              // 拆分点不在任何原始片段中（理论上不应该发生），使用默认逻辑
              firstClip = {
                ...clip,
                endTime: splitTime,
                originalOffset: clip.originalOffset || 0
              };
              secondClip = {
                ...clip,
                id: Date.now(),
                startTime: splitTime,
                offset: clip.offset + (splitTime - clip.startTime),
                originalOffset: clip.originalOffset || 0
              };
            }
          } else {
            // 处理普通片段，保持原有逻辑
            firstClip = {
              ...clip,
              endTime: splitTime,
              originalOffset: clip.originalOffset || 0
            };
            secondClip = {
              ...clip,
              id: Date.now(),
              startTime: splitTime,
              offset: clip.offset + (splitTime - clip.startTime),
              originalOffset: clip.originalOffset || 0
            };
          }
          
          const newTracks = tracks.map(track => {
            if (track.id === clip.trackId) {
              const clipsWithoutOriginal = track.clips.filter(c => c.id !== selectedClip);
              return {
                ...track,
                clips: [...clipsWithoutOriginal, firstClip, secondClip]
              };
            }
            return track;
          });
          
          // 打印拆分操作日志
          console.log('=== 拆分操作日志 ===');
          // 使用音频ID来区分不同的音频文件
          const clipAudioInfo = clip.audioId ? `audio_${clip.audioId.split('_')[1]}` : 'unknown';
          console.log('拆分前的片段:');
          console.log('片段ID:', clip.id);
          console.log('片段时长:', `${(clip.endTime - clip.startTime).toFixed(2)}s`);
          console.log('片段偏移:', `${clip.offset.toFixed(2)}s`);
          console.log('所属音频:', clipAudioInfo);
          console.log('是否为合并片段:', clip.mergedFrom && clip.mergedFrom.length > 1 ? '是' : '否');
          
          if (clip.mergedFrom && clip.mergedFrom.length > 1) {
            console.log('合并片段包含:', clip.mergedFrom.length, '个原始片段');
          }
          
          console.log('拆分点:');
          console.log('拆分时间:', `${currentTime.toFixed(2)}s`);
          console.log('拆分点在片段内的位置:', `${splitTime.toFixed(2)}s`);
          
          // 使用音频ID来区分不同的音频文件
          const firstClipAudioInfo = firstClip.audioId ? `audio_${firstClip.audioId.split('_')[1]}` : 'unknown';
          const secondClipAudioInfo = secondClip.audioId ? `audio_${secondClip.audioId.split('_')[1]}` : 'unknown';
          
          console.log('拆分后的片段:');
          console.log('片段1:', {
            id: firstClip.id,
            时长: `${(firstClip.endTime - firstClip.startTime).toFixed(2)}s`,
            偏移: `${firstClip.offset.toFixed(2)}s`,
            所属音频: firstClipAudioInfo,
            合并组大小: firstClip.mergedFrom ? firstClip.mergedFrom.length : 0
          });
          console.log('片段2:', {
            id: secondClip.id,
            时长: `${(secondClip.endTime - secondClip.startTime).toFixed(2)}s`,
            偏移: `${secondClip.offset.toFixed(2)}s`,
            所属音频: secondClipAudioInfo,
            合并组大小: secondClip.mergedFrom ? secondClip.mergedFrom.length : 0
          });
          console.log('==================');
          
          // 立即更新轨道数据
          setTracks(newTracks);
          setSelectedClip(secondClip.id);
          saveHistory();
        }
      }
    }
  };

  // 合并片段（支持多次合并，将两段音频拼在一起）
  const mergeClips = () => {
    if (selectedClip) {
      // 查找当前选中的片段
      const currentClip = tracks.flatMap(track => track.clips).find(clip => clip.id === selectedClip);
      if (currentClip) {
        const track = tracks.find(t => t.id === currentClip.trackId);
        const sortedClips = [...track.clips].sort((a, b) => a.offset - b.offset);
        const clipIndex = sortedClips.findIndex(c => c.id === selectedClip);
        
        if (clipIndex < sortedClips.length - 1) {
          const nextClip = sortedClips[clipIndex + 1];
          
          // 检查两段音频是否相邻（允许微小误差）
          const currentClipEnd = currentClip.offset + (currentClip.endTime - currentClip.startTime);
          const nextClipStart = nextClip.offset;
          const isAdjacent = Math.abs(currentClipEnd - nextClipStart) < 0.01; // 允许10ms误差
          
          if (isAdjacent) {
            let mergedFrom;
          let totalDuration;
          
          // 获取当前片段的所有原始片段（展开合并片段）
          // 对于非合并组片段，创建深拷贝，确保包含originalOffset属性
          const currentClipOriginals = currentClip.mergedFrom && currentClip.mergedFrom.length > 1 
            ? currentClip.mergedFrom.map(clip => ({
                ...clip,
                originalOffset: clip.originalOffset || 0
              })) 
            : [{
                ...JSON.parse(JSON.stringify(currentClip)),
                originalOffset: currentClip.originalOffset || 0
              }];
          
          // 获取下一个片段的所有原始片段（展开合并片段）
          // 对于非合并组片段，创建深拷贝，确保包含originalOffset属性
          let nextClipOriginals = nextClip.mergedFrom && nextClip.mergedFrom.length > 1 
            ? nextClip.mergedFrom.map(clip => ({
                ...clip,
                originalOffset: clip.originalOffset || 0
              })) 
            : [{
                ...JSON.parse(JSON.stringify(nextClip)),
                originalOffset: nextClip.originalOffset || 0
              }];
          
          // 合并所有原始片段，不调整任何偏移量
          // 无论是合并组片段还是非合并组片段，都保留各自的原始偏移量
          mergedFrom = [
            ...currentClipOriginals,
            ...nextClipOriginals
          ];
            
            // 计算总时长：所有原始片段时长之和
            totalDuration = mergedFrom.reduce((total, clip) => {
              return total + (clip.endTime - clip.startTime);
            }, 0);
            
            // 创建新的合并片段
            const mergedClip = {
              id: Date.now(),
              trackId: currentClip.trackId,
              url: currentClip.url, // 保留第一个片段的URL用于播放，实际合并片段可能包含多个音频文件
              audioId: null, // 合并片段包含多个音频文件，不设置单一audioId
              startTime: currentClip.startTime,
              endTime: currentClip.startTime + totalDuration, // 重新计算总时长
              offset: currentClip.offset,
              isMuted: currentClip.isMuted,
              mergedFrom: mergedFrom
            };
            
            // 更新轨道数据，移除原始片段，添加合并片段
            const newTracks = tracks.map(t => {
              if (t.id === currentClip.trackId) {
                // 移除被合并的两个片段
                const clipsWithoutMerged = t.clips.filter(c => c.id !== currentClip.id && c.id !== nextClip.id);
                // 添加新的合并片段
                return {
                  ...t,
                  clips: [...clipsWithoutMerged, mergedClip]
                };
              }
              return t;
            });
            
            // 打印合并前后的切片时长日志
            console.log('=== 合并操作日志 ===');
            
            // 使用音频ID来区分不同的音频文件
            const currentClipAudioInfo = currentClip.audioId ? `audio_${currentClip.audioId.split('_')[1]}` : 'unknown';
            const nextClipAudioInfo = nextClip.audioId ? `audio_${nextClip.audioId.split('_')[1]}` : 'unknown';
            
            console.log('被合并的片段:');
            console.log('片段1:', {
              id: currentClip.id,
              时长: `${(currentClip.endTime - currentClip.startTime).toFixed(2)}s`,
              偏移: `${currentClip.offset.toFixed(2)}s`,
              所属音频: currentClipAudioInfo
            });
            console.log('片段2:', {
              id: nextClip.id,
              时长: `${(nextClip.endTime - nextClip.startTime).toFixed(2)}s`,
              偏移: `${nextClip.offset.toFixed(2)}s`,
              所属音频: nextClipAudioInfo
            });
            
            console.log('合并后的片段:');
            console.log('合并片段ID:', mergedClip.id);
            console.log('合并后总时长:', `${(mergedClip.endTime - mergedClip.startTime).toFixed(2)}s`);
            console.log('合并后偏移:', `${mergedClip.offset.toFixed(2)}s`);
            // 使用音频ID来区分不同的音频文件
            const mergedClipAudioInfo = mergedClip.audioId ? `audio_${mergedClip.audioId.split('_')[1]}` : 'unknown';
            console.log('合并后所属音频:', mergedClipAudioInfo);
            
            console.log('合并包含的原始片段列表:');
            mergedFrom.forEach((clip, index) => {
              // 使用音频ID和文件名来区分不同的音频文件
              const audioInfo = clip.audioId ? `audio_${clip.audioId.split('_')[1]}` : 'unknown';
              console.log(`  原始片段${index + 1}:`, {
                id: clip.id,
                时长: `${(clip.endTime - clip.startTime).toFixed(2)}s`,
                偏移: `${(clip.originalOffset || 0).toFixed(2)}s`, // 使用originalOffset显示原始导入偏移量
                所属音频: audioInfo
              });
            });
            console.log('==================');
            
            // 更新状态
            // 立即更新轨道数据
            setTracks(newTracks);
            setSelectedClip(mergedClip.id);
            saveHistory();
          }
        }
      }
    }
  };

  // 拖拽开始
  const handleDragStart = (e, clipId) => {
    e.dataTransfer.setData('clipId', clipId);
  };

  // 拖拽结束
  const handleDrop = (e, trackId) => {
    e.preventDefault();
    const clipId = parseInt(e.dataTransfer.getData('clipId'));
    const clip = tracks.flatMap(track => track.clips).find(c => c.id === clipId);
    
    if (clip) {
      // 直接从事件对象获取相对于轨道内容区域的位置
      const trackContentElement = e.currentTarget.querySelector('.track-content');
      if (trackContentElement) {
        // 获取轨道内容区域的位置
        const trackContentRect = trackContentElement.getBoundingClientRect();
        
        // 计算鼠标在轨道内容区域内的相对位置
        const relativeX = e.clientX - trackContentRect.left;
        
        // 考虑缩放因子，转换为实际的像素位置
        const scaledX = relativeX / zoomLevel;
        
        // 转换为秒（100px = 1秒）
        const newOffset = scaledX / 100;
        
        // 吸附逻辑：计算所有可能的吸附点并选择最近的一个
        const snapThreshold = 0.3; // 调整为0.3秒，平衡吸附敏感度和准确性
        const clipDuration = clip.endTime - clip.startTime;
        let bestSnapOffset = newOffset;
        let minDistance = snapThreshold;
        
        // 只遍历目标轨道的片段，寻找可吸附的位置
        const targetTrack = tracks.find(t => t.id === trackId);
        if (targetTrack) {
          // 1. 吸附到其他片段末尾（放在其他片段后面）
          targetTrack.clips.forEach(otherClip => {
            if (otherClip.id !== clipId) {
              const otherClipEnd = otherClip.offset + (otherClip.endTime - otherClip.startTime);
              const distance = Math.abs(newOffset - otherClipEnd);
              if (distance < minDistance) {
                minDistance = distance;
                bestSnapOffset = otherClipEnd;
              }
              
              // 2. 吸附到其他片段开头（放在其他片段前面）
              const otherClipStart = otherClip.offset;
              const clipEnd = newOffset + clipDuration;
              const distanceToStart = Math.abs(clipEnd - otherClipStart);
              if (distanceToStart < minDistance) {
                minDistance = distanceToStart;
                bestSnapOffset = otherClipStart - clipDuration;
              }
            }
          });
        }
        
        // 3. 吸附到秒刻度线（如果没有找到其他更接近的吸附点）
        if (minDistance === snapThreshold) {
          const secondSnapThreshold = 0.1; // 秒刻度吸附阈值
          const nearestSecond = Math.round(newOffset);
          const distanceToSecond = Math.abs(newOffset - nearestSecond);
          if (distanceToSecond <= secondSnapThreshold) {
            bestSnapOffset = nearestSecond;
          }
        }
        
        // 确保位置不会为负数
        const finalOffset = Math.max(0, bestSnapOffset);
        
        // 更新轨道数据
        const newTracks = tracks.map(track => {
          const updatedClips = track.clips.filter(c => c.id !== clipId);
          
          if (track.id === trackId) {
            updatedClips.push({
              ...clip,
              trackId,
              offset: finalOffset
            });
          }
          
          return {
            ...track,
            clips: updatedClips
          };
        });
        
        // 更新轨道数据
        setTracks(newTracks);
        saveHistory();
      }
    }
  };

  // 允许拖拽
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  // 初始化音频上下文
  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
  };

  // 播放/暂停
  const togglePlay = async () => {
    initAudioContext();
    
    if (isPlaying) {
      // 暂停所有音频
      Object.values(audioElementsRef.current).forEach(audio => {
        if (audio) {
          audio.pause();
        }
      });
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      setIsPlaying(false);
    } else {
      // 播放所有音频片段
      const context = audioContextRef.current;
      
      // 先停止所有可能正在播放的音频，但不重置时间
      stopPlay(false);
      
      const startTime = Date.now() - currentTime * 1000;
      
      // 精确更新播放时间，确保与音频播放同步
      const updateTime = () => {
        if (isPlayingRef.current) {
          const elapsed = (Date.now() - startTime) / 1000;
          // 确保播放时间不超过最大音频长度
          if (elapsed >= maxAudioLength) {
            stopPlay();
            return;
          }
          
          // 更新当前时间，确保与音频播放精确同步
          setCurrentTime(elapsed);
          animationFrameRef.current = requestAnimationFrame(updateTime);
        }
      };
      
      // 播放开始标记，用于确保只启动一次时间更新
      let playStarted = false;
      
      // 启动播放后更新状态和时间
      const startPlaybackTracking = () => {
        if (!playStarted) {
          playStarted = true;
          setIsPlaying(true);
          animationFrameRef.current = requestAnimationFrame(updateTime);
        }
      };
      
      // 标记是否有音频片段需要播放
      let hasPlayingClips = false;
      
      tracks.forEach(track => {
        track.clips.forEach(clip => {
          if (!clip.isMuted) {
            // 检查是否是合并片段
            if (clip.mergedFrom && clip.mergedFrom.length > 1) {
              // 处理合并片段，播放所有原始片段内容
              clip.mergedFrom.forEach((originalClip, index) => {
                // 直接使用mergedFrom数组中保存的完整原始片段信息
                if (originalClip) {
                  const audio = new Audio(originalClip.url);
                  const audioKey = `${clip.id}_${index}`;
                  audioElementsRef.current[audioKey] = audio;
                  
                  // 计算这个原始片段在合并片段中的播放时间
                  let clipStartOffset = clip.offset;
                  let clipEndOffset = clip.offset + (originalClip.endTime - originalClip.startTime);
                  
                  // 累加之前所有片段的时长，计算当前片段的起始时间
                  for (let i = 0; i < index; i++) {
                    const prevClip = clip.mergedFrom[i];
                    if (prevClip) {
                      clipStartOffset += (prevClip.endTime - prevClip.startTime);
                    }
                  }
                  clipEndOffset = clipStartOffset + (originalClip.endTime - originalClip.startTime);
                  
                  // 检查当前片段是否应该在当前时间播放
                  const delay = Math.max(0, clipStartOffset - currentTime);
                  if (delay > 0 || currentTime < clipEndOffset) {
                    hasPlayingClips = true;
                  }
                  
                  // 计算音频应该开始播放的时间点
                  const audioStartTime = originalClip.startTime + Math.max(0, currentTime - clipStartOffset);
                  
                  // 设置音频当前时间
                  audio.currentTime = audioStartTime;
                  
                  if (delay > 0) {
                    // 延迟播放
                    const timeoutId = setTimeout(() => {
                      // 检查音频元素是否仍存在，避免在已经被清理的情况下尝试播放
                      if (isPlayingRef.current && audioElementsRef.current[audioKey]) {
                        audio.play().then(() => {
                          // 音频真正开始播放时才启动时间更新
                          startPlaybackTracking();
                        }).catch(err => {
                          // 忽略AbortError，这通常是因为用户快速点击播放/暂停导致的
                          if (err.name !== 'AbortError') {
                            console.error('播放失败:', err);
                          }
                        });
                        
                        // 设置片段结束定时器
                        const playDuration = clipEndOffset - clipStartOffset;
                        setTimeout(() => {
                          if (audioElementsRef.current[audioKey]) {
                            audioElementsRef.current[audioKey].pause();
                            delete audioElementsRef.current[audioKey];
                          }
                        }, playDuration * 1000);
                      }
                    }, delay * 1000);
                    
                    // 保存定时器ID，以便在停止播放时清理
                    audio._delayTimeout = timeoutId;
                  } else if (currentTime < clipEndOffset) {
                    // 立即播放
                    audio.play().then(() => {
                      // 音频真正开始播放时才启动时间更新
                      startPlaybackTracking();
                    }).catch(err => {
                      // 忽略AbortError，这通常是因为用户快速点击播放/暂停导致的
                      if (err.name !== 'AbortError') {
                        console.error('播放失败:', err);
                      }
                    });
                    
                    // 设置片段结束定时器
                    const remainingDuration = clipEndOffset - currentTime;
                    if (remainingDuration > 0) {
                      setTimeout(() => {
                        if (audioElementsRef.current[audioKey]) {
                          audioElementsRef.current[audioKey].pause();
                          delete audioElementsRef.current[audioKey];
                        }
                      }, remainingDuration * 1000);
                    }
                  }
                  
                  // 播放结束时清理
                  audio.onended = () => {
                    delete audioElementsRef.current[audioKey];
                  };
                  
                  // 错误处理
                  audio.onerror = () => {
                    console.error('音频播放错误');
                    delete audioElementsRef.current[audioKey];
                  };
                }
              });
            } else {
              // 处理普通片段
              const audio = new Audio(clip.url);
              audioElementsRef.current[clip.id] = audio;
              
              // 计算音频应该开始播放的时间点
              const clipStartOffset = clip.offset;
              const clipEndOffset = clip.offset + (clip.endTime - clip.startTime);
              const audioStartTime = clip.startTime + Math.max(0, currentTime - clipStartOffset);
              
              // 检查当前片段是否应该在当前时间播放
              const delay = Math.max(0, clipStartOffset - currentTime);
              if (delay > 0 || currentTime < clipEndOffset) {
                hasPlayingClips = true;
              }
              
              // 设置音频当前时间
              audio.currentTime = audioStartTime;
              
              // 计算该片段应该播放的时长
              const remainingDuration = clipEndOffset - currentTime;
              
              if (delay > 0) {
                // 延迟播放
                const timeoutId = setTimeout(() => {
                  // 检查音频元素是否仍存在，避免在已经被清理的情况下尝试播放
                  if (isPlayingRef.current && audioElementsRef.current[clip.id]) {
                    audio.play().then(() => {
                      // 音频真正开始播放时才启动时间更新
                      startPlaybackTracking();
                    }).catch(err => {
                      // 忽略AbortError，这通常是因为用户快速点击播放/暂停导致的
                      if (err.name !== 'AbortError') {
                        console.error('播放失败:', err);
                      }
                    });
                    
                    // 设置片段结束定时器
                    const playDuration = clipEndOffset - clipStartOffset;
                    setTimeout(() => {
                      if (audioElementsRef.current[clip.id]) {
                        audioElementsRef.current[clip.id].pause();
                        delete audioElementsRef.current[clip.id];
                      }
                    }, playDuration * 1000);
                  }
                }, delay * 1000);
                
                // 保存定时器ID，以便在停止播放时清理
                audio._delayTimeout = timeoutId;
              } else if (currentTime < clipEndOffset) {
                // 立即播放
                audio.play().then(() => {
                  // 音频真正开始播放时才启动时间更新
                  startPlaybackTracking();
                }).catch(err => {
                  // 忽略AbortError，这通常是因为用户快速点击播放/暂停导致的
                  if (err.name !== 'AbortError') {
                    console.error('播放失败:', err);
                  }
                });
                
                // 设置片段结束定时器
                if (remainingDuration > 0) {
                  setTimeout(() => {
                    if (audioElementsRef.current[clip.id]) {
                      audioElementsRef.current[clip.id].pause();
                      delete audioElementsRef.current[clip.id];
                    }
                  }, remainingDuration * 1000);
                }
              }
              
              // 播放结束时清理
              audio.onended = () => {
                delete audioElementsRef.current[clip.id];
              };
              
              // 错误处理
              audio.onerror = () => {
                console.error('音频播放错误');
                delete audioElementsRef.current[clip.id];
              };
            }
          }
        });
      });
      
      // 如果没有音频片段需要播放，仍然启动播放头移动
      // 这确保即使当前时间点没有音频，播放键也能正常工作
      startPlaybackTracking();
    }
  };

  // 停止播放
  const stopPlay = (resetTime = true) => {
    // 停止所有音频元素和清理定时器
    Object.values(audioElementsRef.current).forEach(audio => {
      if (audio) {
        // 清理延迟播放定时器
        if (audio._delayTimeout) {
          clearTimeout(audio._delayTimeout);
          delete audio._delayTimeout;
        }
        
        // 移除事件监听器，防止内存泄漏
        audio.onended = null;
        audio.onerror = null;
        
        // 暂停并重置音频
        audio.pause();
        audio.currentTime = 0;
      }
    });
    audioElementsRef.current = {};
    
    // 停止所有音频节点
    Object.values(sourceNodesRef.current).forEach(node => {
      if (node) {
        try {
          node.stop();
        } catch (e) {
          // 忽略已停止的节点错误
        }
        node.disconnect();
      }
    });
    sourceNodesRef.current = {};
    
    // 停止动画帧
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    
    setIsPlaying(false);
    // 根据参数决定是否重置时间
    if (resetTime) {
      setCurrentTime(0);
    }
  };

  // 保存为MP3功能
  const saveAsMp3 = async () => {
    console.log('开始保存MP3...');
    
    if (tracks.length === 0 || tracks.every(track => track.clips.length === 0)) {
      alert('没有可保存的音频片段！');
      return;
    }
    
    try {
      // 创建音频上下文
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      // 计算总时长
      const totalDuration = maxAudioLength;
      
      // 创建离线音频上下文，用于渲染最终音频
      const offlineContext = new OfflineAudioContext(
        2, // 立体声
        audioContext.sampleRate * totalDuration, // 采样数
        audioContext.sampleRate // 采样率
      );
      
      // 处理所有轨道和片段
      for (const track of tracks) {
        for (const clip of track.clips) {
          // 如果片段是合并片段，处理其包含的所有原始片段
          if (clip.mergedFrom && clip.mergedFrom.length > 1) {
            for (const originalClip of clip.mergedFrom) {
              await processClip(originalClip, track, offlineContext);
            }
          } else {
            // 处理普通片段
            await processClip(clip, track, offlineContext);
          }
        }
      }
      
      // 渲染音频
      const renderedBuffer = await offlineContext.startRendering();
      
      // 询问用户保存格式
      const format = prompt('请选择保存格式：\n1. WAV（无损，文件较大）\n2. MP3（有损压缩，文件较小）', '1');
      
      let blob;
      let filename;
      
      if (format === '2') {
        // 导出为MP3格式
        const mp3Blob = await bufferToMp3(renderedBuffer);
        blob = mp3Blob;
        filename = `audio-${Date.now()}.mp3`;
      } else {
        // 导出为WAV格式
        const wavBlob = bufferToWav(renderedBuffer);
        blob = wavBlob;
        filename = `audio-${Date.now()}.wav`;
      }
      
      // 创建下载链接
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      console.log('音频保存成功！');
    } catch (error) {
      console.error('保存音频失败:', error);
      alert('保存音频失败，请查看控制台错误信息。');
    }
    
    // 处理单个片段
    async function processClip(clip, track, offlineContext) {
      return new Promise((resolve, reject) => {
        if (!clip.url) {
          resolve();
          return;
        }
        
        const audio = new Audio();
        audio.crossOrigin = 'anonymous';
        audio.src = clip.url;
        
        audio.onloadedmetadata = () => {
          audio.oncanplaythrough = async () => {
            try {
              // 将音频加载到音频缓冲区
              const response = await fetch(clip.url);
              const arrayBuffer = await response.arrayBuffer();
              const audioBuffer = await offlineContext.decodeAudioData(arrayBuffer);
              
              // 创建源节点
              const source = offlineContext.createBufferSource();
              source.buffer = audioBuffer;
              
              // 创建增益节点（用于静音控制）
              const gainNode = offlineContext.createGain();
              gainNode.gain.value = clip.isMuted ? 0 : 1;
              
              // 连接节点
              source.connect(gainNode);
              gainNode.connect(offlineContext.destination);
              
              // 计算播放时间和持续时间
              const startTime = clip.offset;
              const duration = clip.endTime - clip.startTime;
              
              // 开始播放片段
              source.start(startTime, clip.startTime, duration);
              resolve();
            } catch (error) {
              console.error('处理片段失败:', error);
              resolve();
            }
          };
          
          audio.onerror = (error) => {
            console.error('音频加载失败:', error);
            resolve();
          };
        };
        
        audio.onerror = (error) => {
          console.error('音频元数据加载失败:', error);
          resolve();
        };
      });
    }
    
    // 将AudioBuffer转换为WAV格式
    function bufferToWav(buffer) {
      const numOfChan = buffer.numberOfChannels;
      const length = buffer.length * numOfChan * 2 + 44;
      const bufferArray = new ArrayBuffer(length);
      const view = new DataView(bufferArray);
      const channels = [];
      let offset = 0;
      let pos = 0;
      
      // 写入WAV头
      setUint32(0x46464952); // RIFF标记
      setUint32(length - 8); // 文件长度
      setUint32(0x45564157); // WAVE标记
      setUint32(0x20746d66); // fmt标记
      setUint32(16); // 子块大小
      setUint16(1); // 格式类型 (PCM)
      setUint16(numOfChan); // 通道数
      setUint32(buffer.sampleRate); // 采样率
      setUint32(buffer.sampleRate * 2 * numOfChan); // 字节率
      setUint16(numOfChan * 2); // 块对齐
      setUint16(16); // 采样深度
      setUint32(0x61746164); // data标记
      setUint32(length - pos - 4); // 数据大小
      
      // 写入通道数据
      for (let i = 0; i < numOfChan; i++) {
        channels.push(buffer.getChannelData(i));
      }
      
      while (pos < length) {
        for (let i = 0; i < numOfChan; i++) {
          let sample = Math.max(-1, Math.min(1, channels[i][offset]));
          sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
          view.setInt16(pos, sample, true);
          pos += 2;
        }
        offset++;
      }
      
      function setUint16(data) {
        view.setUint16(pos, data, true);
        pos += 2;
      }
      
      function setUint32(data) {
        view.setUint32(pos, data, true);
        pos += 4;
      }
      
      return new Blob([bufferArray], { type: 'audio/wav' });
    }
    
    // 将AudioBuffer转换为MP3格式
    async function bufferToMp3(buffer) {
      return new Promise((resolve) => {
        // 检查lamejs是否可用
        if (typeof lamejs === 'undefined') {
          alert('MP3编码库未加载，请刷新页面后重试！');
          // 降级为WAV格式
          resolve(bufferToWav(buffer));
          return;
        }
        
        const numOfChan = buffer.numberOfChannels;
        const sampleRate = buffer.sampleRate;
        const samplesPerFrame = 1152;
        
        // 初始化MP3编码器
        const mp3Encoder = new lamejs.Mp3Encoder(numOfChan, sampleRate, 128); // 128kbps
        const mp3Data = [];
        
        // 获取通道数据
        const channels = [];
        for (let i = 0; i < numOfChan; i++) {
          channels.push(buffer.getChannelData(i));
        }
        
        // 将Float32Array转换为Int16Array
        function floatTo16BitPCM(input, output) {
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i]));
            output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
          }
        }
        
        // 处理音频数据
        let remainingSamples = buffer.length;
        let offset = 0;
        
        while (remainingSamples > 0) {
          const samplesToProcess = Math.min(samplesPerFrame, remainingSamples);
          
          // 为每个通道准备当前帧的样本
          const channelBuffers = [];
          for (let i = 0; i < numOfChan; i++) {
            const channelData = channels[i].subarray(offset, offset + samplesToProcess);
            const pcm16 = new Int16Array(samplesToProcess);
            floatTo16BitPCM(channelData, pcm16);
            channelBuffers.push(pcm16);
          }
          
          // 编码当前帧
          let mp3buf;
          if (numOfChan === 2) {
            // 立体声编码
            mp3buf = mp3Encoder.encodeBuffer(channelBuffers[0], channelBuffers[1]);
          } else {
            // 单声道编码
            mp3buf = mp3Encoder.encodeBuffer(channelBuffers[0]);
          }
          
          // 将编码后的数据添加到MP3数据数组
          if (mp3buf.length > 0) {
            mp3Data.push(new Int8Array(mp3buf));
          }
          
          // 更新偏移量和剩余样本数
          offset += samplesToProcess;
          remainingSamples -= samplesToProcess;
        }
        
        // 刷新编码器
        const mp3buf = mp3Encoder.flush();
        if (mp3buf.length > 0) {
          mp3Data.push(new Int8Array(mp3buf));
        }
        
        // 合并所有MP3数据块
        const totalLength = mp3Data.reduce((sum, chunk) => sum + chunk.length, 0);
        const finalMp3Data = new Uint8Array(totalLength);
        
        let pos = 0;
        for (const chunk of mp3Data) {
          finalMp3Data.set(chunk, pos);
          pos += chunk.length;
        }
        
        // 创建MP3 Blob
        resolve(new Blob([finalMp3Data], { type: 'audio/mp3' }));
      });
    }
  };

  // 点击时间轴跳转
  const handleTimelineClick = (e) => {
    const rect = timelineRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    // 减去track-name的宽度（150px），得到相对于时间轴的位置
    let relativeX = Math.max(0, clickX - 150);
    let newTime = (relativeX / zoomLevel) / 100;
    
    // 确保新时间不小于0，但允许超过maxAudioLength，这样可以点击到时间轴的任何位置
    newTime = Math.max(0, newTime);
    
    // 停止当前播放但不重置时间，避免播放头先回到原点
    stopPlay(false);
    
    // 直接设置新的当前时间，实现即时跳转
    setCurrentTime(newTime);
  };

  return (
    <div className="app" ref={containerRef}>
      <header className="header">
        <h1>音频剪辑软件</h1>
        <div className="controls">
          <button onClick={undo} disabled={historyIndex <= 0}>撤销</button>
          <button onClick={redo} disabled={historyIndex >= history.length - 1}>重做</button>
          <input
            type="file"
            accept="audio/*"
            onChange={importAudio}
            style={{ display: 'none' }}
            id="audio-import"
          />
          <label htmlFor="audio-import" className="button">导入音频</label>
          <button onClick={addTrack}>添加轨道</button>
          <button onClick={copyClip} disabled={!selectedClip}>复制</button>
          <button onClick={pasteClip} disabled={!copiedClip}>粘贴</button>
          <button onClick={deleteClip} disabled={!selectedClip}>删除</button>
          <button onClick={toggleMute} disabled={!selectedClip}>静音</button>
          <button onClick={splitClip} disabled={!selectedClip}>拆分</button>
          <button onClick={mergeClips} disabled={!selectedClip}>合并</button>
          <button onClick={togglePlay}>{isPlaying ? '暂停' : '播放'}</button>
          <button onClick={stopPlay}>停止</button>
          <button onClick={saveAsMp3}>保存MP3</button>
          <span style={{ marginLeft: '1rem', fontSize: '0.9rem' }}>
            时间: {currentTime.toFixed(1)}s
          </span>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.1"
            value={zoomLevel}
            onChange={(e) => setZoomLevel(parseFloat(e.target.value))}
            style={{ width: '100px', marginLeft: '1rem' }}
          />
        </div>
      </header>
      
      <main className="main">
        <div 
          className="timeline" 
          ref={timelineRef} 
          style={{ 
            zoom: zoomLevel,
            minWidth: `${maxAudioLength * 100}px`,
            position: 'relative'
          }}
          onClick={handleTimelineClick}
        >
          <div className="timeline-header">
            <div className="track-name">轨道</div>
            <div className="time-ruler">
              {/* 生成时间标记，从0到maxAudioLength向上取整+1，确保完整显示 */}
              {[...Array(Math.ceil(maxAudioLength) + 2)].map((_, i) => (
                <div key={i} className="time-mark">
                  {i}
                </div>
              ))}
            </div>
          </div>
          
          {/* 全局播放头 */}
          <div 
            className="playhead" 
            style={{ 
              position: 'absolute',
              left: `${150 + currentTime * 100}px`, /* 150px是track-name的宽度，直接使用currentTime，不限制最大长度 */
              top: '50px', /* 从timeline-header下方开始 */
              bottom: 0,
              zIndex: 1000
            }}
          ></div>
          
          {tracks.map(track => (
            <div 
              key={track.id} 
              className={`track ${currentTrackId === track.id ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setCurrentTrackId(track.id);
              }}
              onDrop={(e) => handleDrop(e, track.id)}
              onDragOver={handleDragOver}
            >
              <div className="track-name">
                {track.name}
              </div>
              <div className="track-content">
                {track.clips.map(clip => (
                  <div
                    key={clip.id}
                    className={`clip ${selectedClip === clip.id ? 'selected' : ''} ${clip.isMuted ? 'muted' : ''}`}
                    style={{
                      left: `${clip.offset * 100}px`,
                      width: `${(clip.endTime - clip.startTime) * 100}px`,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectClip(clip.id);
                    }}
                    draggable
                    onDragStart={(e) => handleDragStart(e, clip.id)}
                  >
                    <div className="clip-waveform"></div>
                    <div className="clip-info">
                      {clip.offset.toFixed(1)}s - {(clip.offset + clip.endTime - clip.startTime).toFixed(1)}s
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default App;